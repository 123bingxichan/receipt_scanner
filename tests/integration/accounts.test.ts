import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIES } from "@/lib/auth/config";
import { pngFile } from "../helpers/photo";
import { auth, cookiesOf, HOST, params, randomEmail, randomIp, randomPassword, siteRequest } from "../helpers/people";

// Runs only when a real Postgres is available: RUN_DB_TESTS=1 npm test
// Drives the real sign-in and API routes, with real sessions, as two people and an outsider.
const run = process.env.RUN_DB_TESTS === "1" ? describe : describe.skip;

const INVITE = randomPassword();
const emails: string[] = [];
const newEmail = (name?: string) => {
  const email = randomEmail(name);
  emails.push(email);
  return email;
};
const approve = (...list: string[]) => vi.stubEnv("ALLOWED_EMAILS", list.join(", "));

async function database() {
  return (await import("@/lib/db/client")).prisma;
}

let dir: string;
let sent: Array<{ to: string[]; subject: string; text: string }>;

run("accounts", () => {
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "rs-accounts-"));
  });

  beforeEach(async () => {
    vi.stubEnv("LOCAL_NO_SIGN_IN", "off");
    vi.stubEnv("RATE_LIMITS", "on");
    vi.stubEnv("OCR_PROVIDER", "mock");
    vi.stubEnv("STORAGE_PROVIDER", "local");
    vi.stubEnv("LOCAL_STORAGE_DIR", dir);
    vi.stubEnv("AUTH_SECRET", randomPassword().repeat(3));
    vi.stubEnv("SIGNUP_INVITE_CODE", INVITE);
    for (const name of ["RESEND_API_KEY", "EMAIL_FROM", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) vi.stubEnv(name, "");
    (await import("@/lib/auth/server")).resetAuth();
    // Counters shared by everyone would carry over between runs of the tests.
    await (await database()).rateLimit.deleteMany({});
    sent = [];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    const prisma = await database();
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await prisma.rateLimit.deleteMany({});
    await prisma.$disconnect();
    await rm(dir, { recursive: true, force: true });
  });

  /** Pretend to be Resend, keeping the emails. */
  async function withEmail() {
    vi.stubEnv("RESEND_API_KEY", "test-only");
    vi.stubEnv("EMAIL_FROM", "Receipts <receipts@example.com>");
    vi.stubEnv("APP_URL", `https://${HOST}`);
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url) !== "https://api.resend.com/emails") return real(url, init);
      sent.push(JSON.parse(String(init?.body)));
      return Response.json({ id: "1" });
    });
    (await import("@/lib/auth/server")).resetAuth();
  }

  async function join(email: string, password = randomPassword()) {
    const response = await auth("sign-up/email", { body: { email, password, name: "", inviteCode: INVITE } });
    expect(response.status).toBe(200);
    return { email, password, cookie: cookiesOf(response) };
  }

  const whoAmI = async (cookie: string) => {
    const { getCurrentUserId } = await import("@/lib/db/user");
    return getCurrentUserId(siteRequest("/api/receipts", "GET", { cookie })).catch(() => null);
  };

  describe("joining with an invite code", () => {
    it("lets in an approved address with the code, then signs in and out", async () => {
      const email = newEmail();
      approve(email);
      const { password, cookie } = await join(`  ${email.toUpperCase()} `.trim());
      const id = await whoAmI(cookie);
      expect(id).toBeTruthy();

      const again = await auth("sign-in/email", { body: { email, password } });
      expect(again.status).toBe(200);
      const second = cookiesOf(again);
      expect(await whoAmI(second)).toBe(id);

      expect((await auth("sign-out", { cookie: second })).status).toBe(200);
      expect(await whoAmI(second)).toBeNull();
      expect(await whoAmI(cookie)).toBe(id);
    });

    it("answers the same for a wrong code, an unapproved address and a taken one", async () => {
      const [approved, taken, outsider] = [newEmail(), newEmail(), newEmail()];
      approve(approved, taken);
      await join(taken);
      const password = randomPassword();
      const replies = [];
      for (const body of [
        { email: approved, password, name: "", inviteCode: "wrong" },
        { email: approved, password, name: "" },
        { email: outsider, password, name: "", inviteCode: INVITE },
        { email: outsider, password, name: "", inviteCode: "wrong" },
        { email: taken, password, name: "", inviteCode: INVITE }
      ]) {
        const response = await auth("sign-up/email", { body });
        replies.push([response.status, await response.json(), response.headers.getSetCookie()]);
      }
      for (const reply of replies) expect(reply).toEqual(replies[0]);
      expect(replies[0][0]).toBe(400);
      expect(await (await database()).user.count({ where: { email: { in: [approved, outsider] } } })).toBe(0);
    });

    it("makes one account when the same person signs up several times at once", async () => {
      const email = newEmail();
      approve(email);
      const replies = await Promise.all(
        Array.from({ length: 5 }, () => auth("sign-up/email", { body: { email, password: randomPassword(), name: "", inviteCode: INVITE } }))
      );
      expect(replies.map((r) => r.status).sort()).toEqual([200, 400, 400, 400, 400]);
      for (const reply of replies) if (reply.status === 400) expect((await reply.json()).code).toBe("SIGN_UP_REFUSED");
      expect(await (await database()).user.count({ where: { email } })).toBe(1);
    });

    it("stops guessing of the code, from however many addresses", async () => {
      const email = newEmail();
      approve(email);
      const statuses: number[] = [];
      for (let i = 0; i < 31; i++) {
        statuses.push((await auth("sign-up/email", { body: { email, password: randomPassword(), name: "", inviteCode: `guess-${i}` } })).status);
      }
      expect(statuses.slice(0, 30).every((s) => s === 400)).toBe(true);
      expect(statuses[30]).toBe(429);
      // Even the right code has to wait now.
      expect((await auth("sign-up/email", { body: { email, password: randomPassword(), name: "", inviteCode: INVITE } })).status).toBe(429);
    });

    it("counts guesses of the code sent all at once, but not the right code", async () => {
      const people = Array.from({ length: 3 }, () => newEmail());
      approve(...people);
      const signUp = async (email: string, inviteCode: string) =>
        (await auth("sign-up/email", { body: { email, password: randomPassword(), name: "", inviteCode } })).status;
      for (let i = 0; i < 29; i++) expect(await signUp(people[0], "wrong")).toBe(400);
      // One try is left, and using the right code gives it back each time.
      expect(await signUp(people[0], INVITE)).toBe(200);
      expect(await signUp(people[1], INVITE)).toBe(200);
      const statuses = await Promise.all(Array.from({ length: 20 }, (_, i) => signUp(people[2], `guess-${i}`)));
      expect(statuses.sort()).toEqual([400, ...Array(19).fill(429)]);
    });

    it("is closed without a code or email set up, and refuses short passwords", async () => {
      const email = newEmail();
      approve(email);
      expect((await auth("sign-up/email", { body: { email, password: "short", name: "", inviteCode: INVITE } })).status).toBe(400);
      vi.stubEnv("SIGNUP_INVITE_CODE", "");
      for (const inviteCode of ["", undefined, INVITE]) {
        expect((await auth("sign-up/email", { body: { email, password: randomPassword(), name: "", inviteCode } })).status).toBe(400);
      }
      expect(await (await database()).user.count({ where: { email } })).toBe(0);
    });
  });

  describe("joining and resetting by email", () => {
    const tokenIn = (text: string) => text.match(/\/set-password#token=(\S+)/)![1];

    it("sends a link to an approved address only, and answers the same for others", async () => {
      await withEmail();
      const [approved, outsider] = [newEmail(), newEmail()];
      approve(approved);
      const replies = [];
      for (const email of [approved, outsider]) {
        const response = await auth("request-password-reset", { body: { email }, headers: { host: "evil.example", origin: "https://evil.example" } });
        replies.push([response.status, await response.json()]);
      }
      expect(replies[0]).toEqual(replies[1]);
      expect(replies[0][0]).toBe(200);
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      expect(sent[0].to).toEqual([approved]);
      expect(sent[0].text).toContain(`https://${HOST}/set-password#token=`);
      expect(await (await database()).user.count({ where: { email: outsider } })).toBe(0);

      // The direct way in, without opening an email, is shut.
      const direct = await auth("sign-up/email", { body: { email: approved, password: randomPassword(), name: "", inviteCode: INVITE } });
      expect(direct.status).toBe(400);

      const password = randomPassword();
      const token = tokenIn(sent[0].text);
      expect((await auth("reset-password", { body: { newPassword: password, token } })).status).toBe(200);
      expect((await auth("reset-password", { body: { newPassword: randomPassword(), token } })).status).toBe(400);
      const signedIn = await auth("sign-in/email", { body: { email: approved, password } });
      expect(await whoAmI(cookiesOf(signedIn))).toBeTruthy();
      expect((await (await database()).user.findUnique({ where: { email: approved } }))?.emailVerified).toBe(true);
    });

    it("sends no link when it doesn't know its own address, whatever address the request claims, and logs why", async () => {
      await withEmail();
      vi.stubEnv("APP_URL", "");
      vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
      const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const [approved, outsider] = [newEmail(), newEmail()];
      approve(approved);
      const replies = [];
      for (const email of [approved, outsider]) {
        const response = await auth("request-password-reset", { body: { email }, headers: { host: "evil.example", origin: "https://evil.example" } });
        replies.push([response.status, await response.json()]);
      }
      expect(replies[0]).toEqual(replies[1]);
      expect(replies[0][0]).toBe(200);
      await vi.waitFor(() => expect(logged.mock.calls.join()).toContain("APP_URL"));
      expect(logged.mock.calls.join()).not.toContain(approved);
      expect(sent).toHaveLength(0);
    });

    it("answers a burst of requests the same for an approved address and any other", async () => {
      await withEmail();
      const [approved, outsider] = [newEmail(), newEmail()];
      approve(approved);
      const burst = (email: string) =>
        Promise.all(
          Array.from({ length: 8 }, async () => {
            const response = await auth("request-password-reset", { body: { email } });
            return [response.status, await response.json()];
          })
        );
      const replies = [...(await burst(approved)), ...(await burst(outsider))];
      for (const reply of replies) expect(reply).toEqual(replies[replies.length - 1]);
      expect(replies[0][0]).toBe(200);
      expect(await (await database()).user.count({ where: { email: approved } })).toBe(1);
    });

    it("sends one person at most 5 links an hour, however many addresses ask, and doesn't say so", async () => {
      await withEmail();
      const [target, other] = [newEmail(), newEmail()];
      approve(target, other);
      const replies = [];
      for (let i = 0; i < 9; i++) {
        const response = await auth("request-password-reset", { body: { email: i % 2 ? target : target.toUpperCase() } });
        replies.push([response.status, await response.json()]);
      }
      for (const reply of replies) expect(reply).toEqual(replies[0]);
      expect(replies[0][0]).toBe(200);
      // Someone else still gets theirs, which also shows that everything before it has been sent.
      await auth("request-password-reset", { body: { email: other } });
      await vi.waitFor(() => expect(sent.filter((m) => m.to[0] === other)).toHaveLength(1));
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(sent.filter((m) => m.to[0] === target)).toHaveLength(5);
      // The first link still works after the limit is reached.
      const reset = await auth("reset-password", { body: { newPassword: randomPassword(), token: tokenIn(sent[0].text) } });
      expect(reset.status).toBe(200);
    });

    it("ends a person's other links when one is used or the password is changed", async () => {
      const [email, other] = [newEmail(), newEmail()];
      approve(email, other);
      await join(email);
      await withEmail();
      const newLink = async (to: string) => {
        const before = sent.length;
        await auth("request-password-reset", { body: { email: to } });
        await vi.waitFor(() => expect(sent).toHaveLength(before + 1));
        return tokenIn(sent[before].text);
      };
      const use = async (token: string, newPassword = randomPassword()) => (await auth("reset-password", { body: { newPassword, token } })).status;

      const [older, newest, someoneElses] = [await newLink(email), await newLink(email), await newLink(other)];
      const password = randomPassword();
      expect(await use(newest, password)).toBe(200);
      expect(await use(older)).toBe(400);

      const beforeTheChange = await newLink(email);
      const cookie = cookiesOf(await auth("sign-in/email", { body: { email, password } }));
      const change = { currentPassword: password, newPassword: randomPassword() };
      expect((await auth("change-password", { cookie, body: { ...change, currentPassword: "wrong-password" } })).status).toBe(400);
      expect((await auth("change-password", { cookie, body: change })).status).toBe(200);
      expect(await use(beforeTheChange)).toBe(400);
      expect((await auth("sign-in/email", { body: { email, password: change.newPassword } })).status).toBe(200);
      expect(await use(someoneElses)).toBe(200);
    });

    it("signs every device out when the password is reset", async () => {
      const email = newEmail();
      approve(email);
      const { cookie, password: old } = await join(email);
      await withEmail();
      await auth("request-password-reset", { body: { email } });
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      const password = randomPassword();
      await auth("reset-password", { body: { newPassword: password, token: tokenIn(sent[0].text) } });
      expect(await whoAmI(cookie)).toBeNull();
      expect((await auth("sign-in/email", { body: { email, password: old } })).status).toBe(401);
      expect((await auth("sign-in/email", { body: { email, password } })).status).toBe(200);
    });
  });

  describe("signing in", () => {
    it("answers the same for a wrong password, an unknown address and an unapproved one", async () => {
      const [email, removed] = [newEmail(), newEmail()];
      approve(email, removed);
      await join(email);
      const { password } = await join(removed);
      approve(email);
      const replies = [];
      for (const body of [
        { email, password: randomPassword() },
        { email: randomEmail(), password: randomPassword() },
        { email: removed, password }
      ]) {
        const response = await auth("sign-in/email", { body });
        const { code, message } = await response.json();
        replies.push([response.status, code, message, cookiesOf(response)]);
      }
      expect(replies[0][0]).toBe(401);
      for (const reply of replies) expect(reply).toEqual(replies[0]);
    });

    it("pauses an account after 20 wrong passwords from anywhere, even for the right one", async () => {
      const [email, other] = [newEmail(), newEmail()];
      approve(email, other);
      const { password } = await join(email);
      const { password: otherPassword } = await join(other);
      for (let i = 0; i < 20; i++) expect((await auth("sign-in/email", { body: { email, password: `wrong-${i}-guess` } })).status).toBe(401);
      expect((await auth("sign-in/email", { body: { email, password } })).status).toBe(429);
      expect((await auth("sign-in/email", { body: { email: other, password: otherPassword } })).status).toBe(200);
    });

    it("counts guesses sent all at once, for a device of the person's as for anyone else", async () => {
      const email = newEmail();
      approve(email);
      const { cookie } = await join(email);
      const outcomes = async (address: string, tries: number, cookies?: string) => {
        const replies = await Promise.all(
          Array.from({ length: tries }, () => auth("sign-in/email", { cookie: cookies, body: { email: address, password: randomPassword() } }))
        );
        const seen = await Promise.all(replies.map(async (r) => `${r.status} ${(await r.json()).code}`));
        return Object.fromEntries([...new Set(seen)].sort().map((reply) => [reply, seen.filter((other) => other === reply).length]));
      };
      const answers = { "401 INVALID_EMAIL_OR_PASSWORD": 20, "429 TOO_MANY_ATTEMPTS": 20 };
      expect(await outcomes(email, 40)).toEqual(answers);
      expect(await outcomes(randomEmail(), 40)).toEqual(answers);
      expect(await outcomes(email, 25, cookie)).toEqual({ "401 INVALID_EMAIL_OR_PASSWORD": 10, "429 TOO_MANY_ATTEMPTS": 15 });
    });

    it("doesn't count the right password, even among wrong ones", async () => {
      const email = newEmail();
      approve(email);
      const { password } = await join(email);
      const statuses = async (passwords: string[]) =>
        (await Promise.all(passwords.map((word) => auth("sign-in/email", { body: { email, password: word } })))).map((r) => r.status);
      expect(await statuses([...Array.from({ length: 19 }, randomPassword), password])).toEqual([...Array(19).fill(401), 200]);
      for (let i = 0; i < 25; i++) expect(await statuses([password])).toEqual([200]);
    });

    it("lets a device that has signed in before past that pause, with only a few tries of its own", async () => {
      const [email, other] = [newEmail(), newEmail()];
      approve(email, other);
      const { password, cookie: mine } = await join(email);
      const { cookie: theirs } = await join(other);
      await auth("sign-out", { cookie: mine });
      const wrong = (cookie?: string) => auth("sign-in/email", { cookie, body: { email, password: randomPassword() } });
      const right = (cookie?: string) => auth("sign-in/email", { cookie, body: { email, password } });
      for (let i = 0; i < 20; i++) expect((await wrong()).status).toBe(401);
      expect((await right()).status).toBe(429);

      // Having signed in as someone else, or making up a cookie, is no help.
      expect((await right(theirs)).status).toBe(429);
      const forged = mine.replace(/(\.device=.{4})./, (_, start) => `${start}!`);
      expect(forged).not.toBe(mine);
      expect((await right(forged)).status).toBe(429);

      const back = await right(mine);
      expect(back.status).toBe(200);
      expect(await whoAmI(cookiesOf(back))).toBeTruthy();
      // That was the owner's own allowance: everyone else is still paused.
      expect((await right()).status).toBe(429);

      const device = cookiesOf(back);
      for (let i = 0; i < 10; i++) expect((await wrong(device)).status).toBe(401);
      expect((await right(device)).status).toBe(429);
    });

    describe("a device's own tries", () => {
      const signIn = (email: string, password: string, cookie?: string) => auth("sign-in/email", { cookie, body: { email, password } });
      /** Use up the tries that everyone shares, so that only a known device can still sign in. */
      async function pauseEveryoneElse(email: string, password: string) {
        await Promise.all(Array.from({ length: 20 }, () => signIn(email, randomPassword())));
        expect((await signIn(email, password)).status).toBe(429);
      }

      it("don't add up over several sign-ins", async () => {
        const email = newEmail();
        approve(email);
        const { password, cookie } = await join(email);
        const cookies = [cookie];
        for (let i = 0; i < 2; i++) cookies.push(cookiesOf(await signIn(email, password, cookies.at(-1))));
        const statuses = [];
        for (let i = 0; i < 15; i++) statuses.push((await signIn(email, randomPassword(), cookies[i % 3])).status);
        expect(statuses).toEqual([...Array(10).fill(401), ...Array(5).fill(429)]);
      });

      it("end when the password is changed or reset, except on the device that changed it", async () => {
        const email = newEmail();
        approve(email);
        const { password, cookie: old } = await join(email);
        const mine = cookiesOf(await signIn(email, password));
        const changed = randomPassword();
        const reply = await auth("change-password", {
          cookie: mine,
          body: { currentPassword: password, newPassword: changed, revokeOtherSessions: true }
        });
        expect(reply.status).toBe(200);
        await pauseEveryoneElse(email, changed);
        for (const cookie of [old, mine]) expect((await signIn(email, changed, cookie)).status).toBe(429);
        const kept = cookiesOf(await signIn(email, changed, cookiesOf(reply)));
        expect(await whoAmI(kept)).toBeTruthy();

        await withEmail();
        await auth("request-password-reset", { body: { email } });
        await vi.waitFor(() => expect(sent).toHaveLength(1));
        const reset = randomPassword();
        const token = sent[0].text.match(/#token=(\S+)/)![1];
        expect((await auth("reset-password", { body: { newPassword: reset, token } })).status).toBe(200);
        expect((await signIn(email, reset, kept)).status).toBe(429);
      });

      it("end a year after the last sign-in", async () => {
        const email = newEmail();
        approve(email);
        const { password, cookie } = await join(email);
        vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 360 * 86_400_000 });
        try {
          await pauseEveryoneElse(email, password);
          expect((await signIn(email, password, cookie)).status).toBe(200);
          vi.setSystemTime(Date.now() + 10 * 86_400_000);
          await pauseEveryoneElse(email, password);
          expect((await signIn(email, password, cookie)).status).toBe(429);
        } finally {
          vi.useRealTimers();
        }
      });
    });

    it("limits tries from one address across accounts", async () => {
      const ip = randomIp();
      const statuses = [];
      for (let i = 0; i < 11; i++) statuses.push((await auth("sign-in/email", { ip, body: { email: randomEmail(), password: randomPassword() } })).status);
      expect(statuses).toEqual([...Array(10).fill(401), 429]);
    });

    it("shuts a person out at once when their address leaves the list", async () => {
      const email = newEmail();
      approve(email);
      const { cookie } = await join(email);
      expect(await whoAmI(cookie)).toBeTruthy();
      approve(randomEmail());
      expect(await whoAmI(cookie)).toBeNull();
    });

    it("lasts 60 days from the last day it was used", async () => {
      const email = newEmail();
      approve(email);
      const { cookie } = await join(email);
      const prisma = await database();
      const userId = (await whoAmI(cookie))!;
      const day = 86_400_000;
      await prisma.session.updateMany({ where: { userId }, data: { expiresAt: new Date(Date.now() + 10 * day) } });
      // Ordinary requests don't extend it. The app's own call when it opens does, and renews the cookie.
      expect(await whoAmI(cookie)).toBe(userId);
      expect((await prisma.session.findFirst({ where: { userId } }))!.expiresAt.getTime()).toBeLessThan(Date.now() + 11 * day);
      const renewed = await auth("get-session", { method: "GET", cookie });
      expect(cookiesOf(renewed)).toContain("session_token");
      expect((await prisma.session.findFirst({ where: { userId } }))!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 59 * day);
    });

    it("rejects changed, stolen-secret and expired cookies", async () => {
      const email = newEmail();
      approve(email);
      const { cookie } = await join(email);
      const [name, value] = cookie.split("; ").find((c) => c.includes("session_token"))!.split("=");
      const [token] = decodeURIComponent(value).split(".");
      expect(await whoAmI(`${name}=${token}`)).toBeNull();
      expect(await whoAmI(`${name}=${encodeURIComponent(`${token}.AAAA`)}`)).toBeNull();
      const prisma = await database();
      await prisma.session.updateMany({ where: { token }, data: { expiresAt: new Date(Date.now() - 1000) } });
      expect(await whoAmI(cookie)).toBeNull();
    });

    it("sets a cookie scripts can't read and other sites can't send", async () => {
      const email = newEmail();
      approve(email);
      const { password } = await join(email);
      const response = await auth("sign-in/email", { body: { email, password } });
      const session = response.headers.getSetCookie().find((c) => c.includes("session_token"))!;
      // middleware.ts looks for this name.
      expect(SESSION_COOKIES).toContain(session.split("=")[0]);
      expect(session).toMatch(/HttpOnly/i);
      expect(session).toMatch(/SameSite=Lax/i);
      expect(session).toMatch(/Path=\//i);
    });
  });

  it("answers 400, not 500, to characters the database can't hold", async () => {
    await withEmail();
    const [email, bad] = [newEmail(), "a\u0000b"];
    approve(email, `${bad}@example.com`);
    for (const [path, body] of Object.entries({
      "sign-in/email": { email: `${bad}@example.com`, password: randomPassword() },
      "sign-up/email": { email, password: randomPassword(), name: bad, inviteCode: INVITE },
      "request-password-reset": { email: `${bad}@example.com` },
      "reset-password": { newPassword: randomPassword(), token: bad }
    })) {
      expect([path, (await auth(path, { body })).status]).toEqual([path, 400]);
    }
    expect((await auth("callback/google?state=a%00b&code=x", { method: "GET" })).status).toBe(400);
  });

  it("refuses sign-in requests from other sites, and parts of the library the app doesn't use", async () => {
    const body = { email: randomEmail(), password: randomPassword() };
    expect((await auth("sign-in/email", { body, headers: { origin: "https://evil.example" } })).status).toBe(403);
    for (const path of ["update-user", "change-email", "list-sessions", "link-social", "sign-in/anonymous", "set-password", "../receipts"]) {
      expect([path, (await auth(path)).status]).toEqual([path, 404]);
    }
    expect((await auth("list-sessions", { method: "GET" })).status).toBe(404);
  });

  it("keeps Google hidden until its keys are set", async () => {
    const start = () => auth("sign-in/social", { body: { provider: "google", callbackURL: "/" } });
    expect((await start()).status).toBe(404);
    vi.stubEnv("GOOGLE_CLIENT_ID", "id.apps.googleusercontent.com");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-only");
    (await import("@/lib/auth/server")).resetAuth();
    const { url } = await (await start()).json();
    expect(url).toMatch(/^https:\/\/accounts\.google\.com\//);
    expect(new URL(url).searchParams.get("redirect_uri")).toBe(`https://${HOST}/api/auth/callback/google`);
    const away = await auth("sign-in/social", { body: { provider: "google", callbackURL: "https://evil.example/" } });
    expect(away.status).toBe(403);
  });

  describe("signing in with Google", () => {
    /** Go through Google and back, with Google's part played by an answer that says who this is. */
    async function signInWithGoogle(email: string) {
      const start = await auth("sign-in/social", { body: { provider: "google", callbackURL: "/" } });
      const state = new URL((await start.json()).url).searchParams.get("state");
      const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
      const person = { sub: `google-${email}`, email, email_verified: true, name: "", iss: "https://accounts.google.com", aud: "test-only" };
      vi.stubGlobal("fetch", async (url: string | URL | Request) => {
        const address = url instanceof Request ? url.url : String(url);
        if (address !== "https://oauth2.googleapis.com/token") throw new Error(`Unexpected request to ${address}`);
        return Response.json({ access_token: "a", token_type: "Bearer", expires_in: 3600, id_token: `${part({ alg: "RS256" })}.${part(person)}.x` });
      });
      return auth(`callback/google?code=c&state=${state}`, { method: "GET", cookie: cookiesOf(start) });
    }
    beforeEach(async () => {
      vi.stubEnv("GOOGLE_CLIENT_ID", "test-only");
      vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-only");
      (await import("@/lib/auth/server")).resetAuth();
    });

    it("lets in an approved person, the first time and after", async () => {
      const email = newEmail();
      approve(email);
      const id = await whoAmI(cookiesOf(await signInWithGoogle(email)));
      expect(id).toBeTruthy();
      expect(await whoAmI(cookiesOf(await signInWithGoogle(email)))).toBe(id);
    });

    it("still asks for the password of an account that has one before deleting it", async () => {
      const [withPassword, googleOnly] = [newEmail(), newEmail()];
      approve(withPassword, googleOnly);
      const { cookie, password } = await join(withPassword);
      const remove = async (cookies: string | undefined, body = {}) => (await auth("delete-user", { cookie: cookies, body })).status;
      for (const body of [{}, { password: "" }, { password: randomPassword() }]) expect(await remove(cookie, body)).toBe(400);
      expect(await whoAmI(cookie)).toBeTruthy();
      expect(await remove(cookie, { password })).toBe(200);
      expect(await whoAmI(cookie)).toBeNull();

      const google = cookiesOf(await signInWithGoogle(googleOnly));
      expect(await remove(undefined)).toBe(401);
      expect(await remove(google)).toBe(200);
      expect(await whoAmI(google)).toBeNull();
    });

    it("gives no session to someone who was never approved, or no longer is", async () => {
      const [stranger, removed] = [newEmail(), newEmail()];
      approve(removed);
      expect(await whoAmI(cookiesOf(await signInWithGoogle(removed)))).toBeTruthy();
      approve(newEmail());
      const prisma = await database();
      const sessions = await prisma.session.count({ where: { user: { email: removed } } });
      for (const email of [stranger, removed]) {
        expect((await signInWithGoogle(email)).headers.getSetCookie().join()).not.toContain("session_token=");
      }
      expect(await prisma.session.count({ where: { user: { email: removed } } })).toBe(sessions);
      expect(await prisma.user.count({ where: { email: stranger } })).toBe(0);
    });
  });

  it("changes a password, signing out every other device, but not for someone who was removed", async () => {
    const [email, removed] = [newEmail(), newEmail()];
    approve(email, removed);
    const [me, them] = [await join(email), await join(removed)];
    const elsewhere = cookiesOf(await auth("sign-in/email", { body: { email, password: me.password } }));
    const change = (person: { cookie: string; password: string }, newPassword: string) =>
      auth("change-password", { cookie: person.cookie, body: { currentPassword: person.password, newPassword, revokeOtherSessions: true } });

    const password = randomPassword();
    const changed = await change(me, password);
    expect(changed.status).toBe(200);
    expect(await whoAmI(cookiesOf(changed))).toBeTruthy();
    for (const old of [me.cookie, elsewhere]) expect(await whoAmI(old)).toBeNull();
    expect((await auth("sign-in/email", { body: { email, password } })).status).toBe(200);

    approve(email);
    expect((await change(them, randomPassword())).status).toBe(401);
    approve(email, removed);
    expect((await auth("sign-in/email", { body: { email: removed, password: them.password } })).status).toBe(200);
  });

  describe("two people", () => {
    /** Next.js passes the request even to handlers that don't declare it. */
    const get = (handler: unknown, url: string, cookie: string) =>
      (handler as (request: Request) => Promise<Response>)(siteRequest(url, "GET", { cookie }));

    async function pair() {
      const [a, b] = [newEmail("anna"), newEmail("ben")];
      approve(a, b);
      return { anna: await join(a), ben: await join(b) };
    }

    async function scan(cookie: string) {
      const { POST } = await import("@/app/api/receipts/route");
      const form = new FormData();
      form.append("file", pngFile());
      return POST(siteRequest("/api/receipts", "POST", { cookie, body: form }));
    }

    it("can't see, change, approve, delete or open each other's receipts and photos", async () => {
      const { anna, ben } = await pair();
      const created = await scan(anna.cookie);
      expect(created.status).toBe(201);
      const { receipt } = await created.json();

      const collection = await import("@/app/api/receipts/route");
      const single = await import("@/app/api/receipts/[id]/route");
      const approval = await import("@/app/api/receipts/[id]/approve/route");
      const image = await import("@/app/api/receipts/[id]/image/route");
      const as = (cookie: string, method: string, body?: unknown) => siteRequest(`/api/receipts/${receipt.id}`, method, { cookie, body });
      const edit = { merchant: "Taken over", purchasedAt: "2026-10-03T12:00:00.000Z", items: [] };

      const attempts = {
        read: await single.GET(as(ben.cookie, "GET"), params(receipt.id)),
        edit: await single.PATCH(as(ben.cookie, "PATCH", edit), params(receipt.id)),
        remove: await single.DELETE(as(ben.cookie, "DELETE"), params(receipt.id)),
        approve: await approval.POST(as(ben.cookie, "POST", {}), params(receipt.id)),
        photo: await image.GET(as(ben.cookie, "GET"), params(receipt.id))
      };
      expect(Object.fromEntries(Object.entries(attempts).map(([k, r]) => [k, r.status]))).toEqual({
        read: 404, edit: 404, remove: 404, approve: 404, photo: 404
      });
      const list = await collection.GET(siteRequest("/api/receipts", "GET", { cookie: ben.cookie }));
      expect(JSON.stringify(await list.json())).not.toContain(receipt.id);

      const photo = await image.GET(as(anna.cookie, "GET"), params(receipt.id));
      expect([photo.status, photo.headers.get("content-type"), photo.headers.get("cache-control")]).toEqual([200, "image/jpeg", "private, no-store"]);
      expect((await single.GET(as(anna.cookie, "GET"), params(receipt.id))).status).toBe(200);
    });

    it("can't see, change or delete each other's recipes and pantry", async () => {
      const { anna, ben } = await pair();
      const prisma = await database();
      const annaId = (await whoAmI(anna.cookie))!;
      const recipes = await import("@/app/api/recipes/route");
      const recipe = await import("@/app/api/recipes/[id]/route");
      const made = await recipes.POST(
        siteRequest("/api/recipes", "POST", { cookie: anna.cookie, body: { name: "Secret soup", servings: 2, ingredientsText: "1 onion" } })
      );
      expect(made.status).toBe(201);
      const { id } = (await made.json()).recipe;
      const as = (method: string, body?: unknown) => siteRequest(`/api/recipes/${id}`, method, { cookie: ben.cookie, body });
      expect((await recipe.GET(as("GET"), params(id))).status).toBe(404);
      expect((await recipe.PATCH(as("PATCH", { name: "Mine" }), params(id))).status).toBe(404);
      expect((await recipe.DELETE(as("DELETE"), params(id))).status).toBe(404);
      expect((await prisma.recipe.findUnique({ where: { id } }))?.name).toBe("Secret soup");
      expect((await prisma.recipe.findUnique({ where: { id } }))?.userId).toBe(annaId);

      const listed = await get(recipes.GET, "/api/recipes", ben.cookie);
      expect(JSON.stringify(await listed.json())).not.toContain("Secret soup");
    });

    it("download only their own data", async () => {
      const { anna, ben } = await pair();
      await scan(anna.cookie);
      const { GET } = await import("@/app/api/account/export/route");
      const mine = await (await get(GET, "/api/account/export", anna.cookie)).json();
      const theirs = await (await get(GET, "/api/account/export", ben.cookie)).json();
      expect(mine.account.email).toBe(anna.email);
      expect(mine.Receipt).toHaveLength(1);
      expect(mine.Receipt[0].lineItems.length).toBeGreaterThan(0);
      expect(JSON.stringify(mine)).not.toMatch(/"password"|"token"/i);
      expect(theirs.Receipt).toHaveLength(0);
    });

    it("delete an account with its photos and nobody else's", async () => {
      const { anna, ben } = await pair();
      const [annaId, benId] = [(await whoAmI(anna.cookie))!, (await whoAmI(ben.cookie))!];
      await scan(anna.cookie);
      await scan(ben.cookie);
      expect(await readdir(path.join(dir, annaId))).toHaveLength(1);

      expect((await auth("delete-user", { cookie: anna.cookie })).status).toBe(400);
      expect((await auth("delete-user", { cookie: anna.cookie, body: { password: randomPassword() } })).status).toBe(400);
      expect(await whoAmI(anna.cookie)).toBe(annaId);

      expect((await auth("delete-user", { cookie: anna.cookie, body: { password: anna.password } })).status).toBe(200);
      const prisma = await database();
      expect(await prisma.user.count({ where: { id: annaId } })).toBe(0);
      expect(await prisma.receipt.count({ where: { userId: annaId } })).toBe(0);
      expect(await prisma.session.count({ where: { userId: annaId } })).toBe(0);
      expect(await readdir(path.join(dir, annaId))).toHaveLength(0);
      expect(await prisma.receipt.count({ where: { userId: benId } })).toBe(1);
      expect(await readdir(path.join(dir, benId))).toHaveLength(1);
    });
  });

  describe("limits on scans", () => {
    it("counts each person's scans, and not files that were never read", async () => {
      vi.stubEnv("SCANS_PER_DAY", "2");
      const email = newEmail();
      approve(email);
      const { cookie } = await join(email);
      const { POST } = await import("@/app/api/receipts/route");
      const send = (file: File) => {
        const body = new FormData();
        body.append("file", file);
        return POST(siteRequest("/api/receipts", "POST", { cookie, body }));
      };
      expect((await send(new File(["not a photo"], "x.png", { type: "image/png" }))).status).toBe(400);
      expect((await send(pngFile())).status).toBe(201);
      expect((await send(pngFile())).status).toBe(201);
      const refused = await send(pngFile());
      expect(refused.status).toBe(429);
      expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(80_000);
      expect((await refused.json()).error).toMatch(/today's limit/);
    });

    it("lets exactly the allowed number through when they all arrive at once", async () => {
      const { consume, spend } = await import("@/lib/auth/limits");
      const key = `burst:${randomPassword()}`;
      const results = await Promise.all(Array.from({ length: 25 }, () => consume(key, 7, 60)));
      expect(results.filter((r) => r.allowed)).toHaveLength(7);
      const scans = await Promise.all(Array.from({ length: 15 }, () => spend("scan", key)));
      expect(scans.filter((scan) => scan.refused === null)).toHaveLength(6);
    });

    it("stores no addresses in the counters", async () => {
      const email = newEmail();
      approve(email);
      await auth("sign-in/email", { ip: "10.9.8.7", body: { email, password: randomPassword() } });
      const rows = JSON.stringify(await (await database()).rateLimit.findMany());
      expect(rows).toContain("signin-failures:");
      expect(rows).not.toContain(email);
      expect(rows).not.toContain("10.9.8.7");
    });
  });
});
