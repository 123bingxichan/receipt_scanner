import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { after } from "next/server";
import {
  appUrl,
  authSecret,
  COOKIE_PREFIX,
  emailConfigured,
  googleConfigured,
  isApproved,
  MAX_PASSWORD,
  MIN_PASSWORD,
  normalizeEmail,
  secureCookies,
  signUpMode
} from "@/lib/auth/config";
import { passwordLinkEmail, passwordLinksOf, sendEmail } from "@/lib/auth/email";
import { clearLimit, consume, giveBack } from "@/lib/auth/limits";
import { prisma } from "@/lib/db/client";
import { getStorage } from "@/lib/storage";
import { isStorable } from "@/lib/storable";

const DAY = 86_400;
const HOUR = 3_600;

/** Failed sign-ins allowed per account, from anywhere, before a pause. Limits per address are in `rateLimit`. */
const SIGN_IN_FAILURES = { max: 20, window: 900 };
/** The same for one device that has signed in to the account before, counted apart from everyone else. */
const DEVICE_FAILURES = { max: 10, window: 900 };
/** How long after its last sign-in a device still counts as known. */
const DEVICE_KNOWN = 365 * DAY;
/** Password links sent to one person, whoever asks for them. */
const LINKS_SENT = { max: 5, window: HOUR };
/** Wrong invite codes allowed, from everyone together, before a pause. */
const WRONG_CODES = { max: 30, window: HOUR };

const sameText = (a: string, b: string) => {
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
};

/**
 * A mark left on a device by signing in, so that strangers guessing a person's password can't keep the
 * person out too. It is no way in: it only gives the device its own, smaller number of tries. It is for one
 * account, its present password and a limited time, in a form only this server can make, so an invented mark,
 * another account's, or one from before the password was changed is worth nothing.
 */
async function deviceMark(email: string, id: string, expires: number): Promise<string | null> {
  const account = await prisma.account.findFirst({ where: { providerId: "credential", user: { email } }, select: { password: true } });
  if (!account?.password) return null;
  const facts = JSON.stringify(["device", id, expires, email, account.password]);
  return `${id}~${expires}~${createHmac("sha256", authSecret()).update(facts).digest("base64url")}`;
}

/** The device's id, if its mark is a good one for this account. */
async function knownDevice(email: string, mark: string | null | undefined): Promise<string | null> {
  if (!mark) return null;
  const [id, expires] = mark.split("~");
  if (!(Number(expires) > Date.now())) return null;
  const good = await deviceMark(email, id, Number(expires));
  return good && sameText(mark, good) ? id : null;
}

/** Which counter a sign-in try goes on: this device's own, or the one everyone shares. */
const failuresOf = (email: string, device: string | null) =>
  device
    ? { key: `signin-failures-device:${email}|${device}`, ...DEVICE_FAILURES }
    : { key: `signin-failures:${email}`, ...SIGN_IN_FAILURES };

/** One answer for every refused sign-up, so it doesn't tell which addresses are approved or registered. */
const signUpRefused = () =>
  new APIError("BAD_REQUEST", {
    code: "SIGN_UP_REFUSED",
    message: "That didn't work. Check the email address and invite code. If you already have an account, sign in instead."
  });

const tooMany = (seconds: number) =>
  new APIError("TOO_MANY_REQUESTS", {
    code: "TOO_MANY_ATTEMPTS",
    message: `Too many attempts. Try again in ${Math.ceil(seconds / 60)} min.`
  });

function createAuth() {
  return betterAuth({
    appName: "Receipt Scan",
    // No fixed baseURL: every address that reaches this app is trusted for requests from itself, and no other.
    secret: authSecret(),
    database: prismaAdapter(prisma, { provider: "postgresql", transaction: true }),
    telemetry: { enabled: false },
    logger: {
      level: "error",
      // Details can hold email addresses, so production logs only say what kind of problem it was.
      log: (level, message, ...details) =>
        process.env.NODE_ENV === "production"
          ? console.error(`Sign-in ${level}:`, message.replace(/\S+@\S+/g, "(email)").slice(0, 200))
          : console.error(`Sign-in ${level}:`, message, ...details)
    },
    onAPIError: { errorURL: "/sign-in" },

    session: { expiresIn: 60 * DAY, updateAge: DAY },
    account: { encryptOAuthTokens: true, accountLinking: { enabled: true, trustedProviders: [] } },
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      useSecureCookies: secureCookies(),
      disableCSRFCheck: false,
      disableOriginCheck: false,
      // Vercel sets this header itself and drops what the visitor sent.
      ipAddress: { ipAddressHeaders: process.env.VERCEL ? ["x-vercel-forwarded-for", "x-forwarded-for"] : ["x-forwarded-for"] },
      backgroundTasks: {
        // Send emails after answering, so the answer takes as long whether or not there is one to send.
        handler: (task) => {
          const quiet = task.catch((error) => console.error("Sending email failed:", error instanceof Error ? error.message : "unknown"));
          try {
            after(() => quiet);
          } catch {
            void quiet;
          }
        }
      }
    },

    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/*": { window: 60, max: 10 },
        "/sign-up/email": { window: 600, max: 10 },
        "/request-password-reset": { window: 600, max: 5 },
        "/reset-password": { window: 600, max: 10 },
        "/change-password": { window: 600, max: 10 },
        "/delete-user": { window: 600, max: 10 }
      },
      customStorage: {
        get: async () => null,
        set: async () => undefined,
        consume: async (key, rule) => {
          const { allowed, retryAfter } = await consume(`auth:${key}`, rule.max, rule.window);
          return { allowed, retryAfter: allowed ? null : retryAfter };
        }
      }
    },

    emailAndPassword: {
      enabled: true,
      minPasswordLength: MIN_PASSWORD,
      maxPasswordLength: MAX_PASSWORD,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: HOUR,
      ...(emailConfigured()
        ? {
            sendResetPassword: async ({ user, token }: { user: { id: string; email: string }; token: string }) => {
              if (!isApproved(user.email)) return;
              const site = appUrl();
              if (!site) {
                console.error("A password link wasn't sent: APP_URL isn't set, so the app doesn't know its own address to put in it.");
                return;
              }
              // Here, after the answer has gone out, so that nothing about the answer tells it was reached.
              if (!(await consume(`password-links:${normalizeEmail(user.email)}`, LINKS_SENT.max, LINKS_SENT.window)).allowed) return;
              const isNew = !(await prisma.account.findFirst({ where: { userId: user.id }, select: { id: true } }));
              // After "#", so the token never reaches server logs.
              await sendEmail(passwordLinkEmail(user.email, `${site}/set-password#token=${token}`, isNew));
            }
          }
        : {}),
      onPasswordReset: async ({ user }) => {
        await prisma.verification.deleteMany({ where: passwordLinksOf(user.id) });
        await prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } });
      }
    },
    socialProviders: googleConfigured()
      ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!.trim(), clientSecret: process.env.GOOGLE_CLIENT_SECRET!.trim(), prompt: "select_account" } }
      : {},

    user: {
      deleteUser: {
        enabled: true,
        // Photos first: if that fails, the account stays and can be deleted again, leaving nothing behind.
        beforeDelete: async (user) => {
          const receipts = await prisma.receipt.findMany({ where: { userId: user.id }, select: { imageUrl: true } });
          const storage = getStorage();
          for (const { imageUrl } of receipts) await storage.remove(imageUrl);
        }
      }
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (Object.values(ctx.body ?? {}).some((value) => typeof value === "string" && !isStorable(value))) {
          throw new APIError("BAD_REQUEST", { code: "INVALID_TEXT", message: "That has a character in it that can't be used." });
        }

        // Every try counts before the password is looked at, so guesses sent all at once can't all get in under the
        // limit. The hook below takes the count away again when the password was right.
        if (ctx.path === "/sign-in/email") {
          const email = normalizeEmail(String(ctx.body?.email ?? ""));
          const failures = failuresOf(email, await knownDevice(email, ctx.getCookie(ctx.context.createAuthCookie("device").name)));
          const { allowed, retryAfter } = await consume(failures.key, failures.max, failures.window);
          if (!allowed) throw tooMany(retryAfter);
        }

        if (ctx.path === "/sign-up/email") {
          const { inviteCode, ...body } = (ctx.body ?? {}) as Record<string, unknown>;
          const expected = process.env.SIGNUP_INVITE_CODE?.trim();
          if (signUpMode() !== "invite" || !expected) throw signUpRefused();
          // Counted first here too, and given back for the right code.
          const { allowed, retryAfter } = await consume("invite-codes:everyone", WRONG_CODES.max, WRONG_CODES.window);
          if (!allowed) throw tooMany(retryAfter);
          if (!sameText(String(inviteCode ?? "").trim(), expected)) throw signUpRefused();
          await giveBack("invite-codes:everyone");
          const email = normalizeEmail(String(body.email ?? ""));
          const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
          if (!isApproved(email) || taken) throw signUpRefused();
          return { context: { ...ctx, body: { ...body, email, name: String(body.name ?? "").trim().slice(0, 100) } } };
        }

        // By email, signing up and resetting a password are the same request. An approved address without an
        // account gets an empty one here; it has no password until the emailed link is opened.
        if (ctx.path === "/request-password-reset" && signUpMode() === "email") {
          const email = normalizeEmail(String(ctx.body?.email ?? ""));
          if (isApproved(email)) {
            // One statement, so that requests arriving together don't trip over each other.
            await prisma.user.createMany({ data: { email, name: "" }, skipDuplicates: true });
          }
        }

        // The library deletes without one if the person signed in lately. That is only for those who have no password.
        if (ctx.path === "/delete-user" && !ctx.body?.password) {
          const session = await getSessionFromCtx(ctx);
          const account = session && (await ctx.context.internalAdapter.findCredentialAccount(session.user.id));
          if (account?.password) throw new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD", message: "Enter your password." });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (!["/sign-in/email", "/sign-up/email", "/change-password"].includes(ctx.path)) return;
        if (ctx.context.newSession) {
          const { email } = ctx.context.newSession.user;
          const cookie = ctx.context.createAuthCookie("device", { maxAge: DEVICE_KNOWN });
          const device = await knownDevice(email, ctx.getCookie(cookie.name));
          if (ctx.path === "/sign-in/email") await clearLimit(failuresOf(email, device).key);
          // A known device keeps its id, and with it the count of its tries.
          const mark = await deviceMark(email, device ?? randomBytes(12).toString("base64url"), Date.now() + DEVICE_KNOWN * 1000);
          if (mark) ctx.setCookie(cookie.name, mark, cookie.attributes);
        } else if (ctx.path === "/sign-up/email" && (ctx.context.returned as { statusCode?: number } | undefined)?.statusCode === 422) {
          // Two sign-ups for one address at once: the library's own answer would say that it's taken.
          throw signUpRefused();
        }
      })
    },
    // The "before" ones run inside the library's transactions, which hold a database connection. Using `prisma` there
    // would wait for a second one, and enough requests doing that at once wait for each other until they fail. So look
    // things up through the library, which uses the transaction's own connection. "After" means after the transaction.
    databaseHooks: {
      user: {
        create: {
          // The last word on who can join, whichever way they came (this is what covers Google).
          before: async (user) => {
            if (!isApproved(user.email)) throw signUpRefused();
          }
        }
      },
      account: {
        update: {
          // Changing the password on the Account page. Resetting it by link is `onPasswordReset`, above.
          after: async (account) => {
            if (account.providerId === "credential") await prisma.verification.deleteMany({ where: passwordLinksOf(account.userId) });
          }
        }
      },
      session: {
        create: {
          // Someone taken off the list gets no new session, whichever way they came.
          before: async (session, ctx) => {
            const user = await ctx?.context.internalAdapter.findUserById(session.userId);
            if (!user || !isApproved(user.email)) {
              throw new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" });
            }
          }
        }
      }
    }
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

/** Made on first use rather than on import, so that building the app needs no secrets. */
export function getAuth() {
  return (instance ??= createAuth());
}

/** For tests, which change the settings between cases. */
export function resetAuth() {
  instance = undefined;
}
