/**
 * Who may use the app and how they sign in, read from environment variables. No server-only imports:
 * middleware.ts uses this too.
 */

const env = (name: string) => process.env[name]?.trim() || undefined;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** The addresses in ALLOWED_EMAILS, separated by commas, semicolons, spaces or new lines. */
export function approvedEmails(): Set<string> {
  return new Set(
    (env("ALLOWED_EMAILS") ?? "")
      .split(/[\s,;]+/)
      .map((e) => normalizeEmail(e.replace(/^["'<]+|["'>]+$/g, "")))
      .filter((e) => e.includes("@"))
  );
}

/** Checked at sign-up, at sign-in and on every request, so taking an address off the list shuts it out. */
export function isApproved(email: string | null | undefined): boolean {
  return Boolean(email) && approvedEmails().has(normalizeEmail(email!));
}

export const emailConfigured = () => Boolean(env("RESEND_API_KEY") && env("EMAIL_FROM"));
export const googleConfigured = () => Boolean(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET"));

/**
 * How a new person proves an approved address is theirs, since anyone can type someone else's:
 * "email" sends a link to it, and the password is chosen only after opening that link;
 * "invite" asks for the code the owner gave them. With neither set up, nobody new can join.
 */
export type SignUpMode = "email" | "invite" | "closed";
export function signUpMode(): SignUpMode {
  if (emailConfigured()) return "email";
  return env("SIGNUP_INVITE_CODE") ? "invite" : "closed";
}

export const COOKIE_PREFIX = "receipt-scan";
/** What Better Auth names the session cookie, over http (a computer) and https (the live site). */
export const SESSION_COOKIES = [`${COOKIE_PREFIX}.session_token`, `__Secure-${COOKIE_PREFIX}.session_token`];

export const MIN_PASSWORD = 10;
export const MAX_PASSWORD = 128;

const isProduction = () => process.env.NODE_ENV === "production";
const isLocalHost = (host: string | null | undefined) =>
  /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host ?? "");

/**
 * Whether this request may use the app without signing in, as the laptop's one local user. Needs all of:
 *   - a development server. NODE_ENV is fixed when the app is built, so no setting turns this on in production;
 *   - LOCAL_NO_SIGN_IN=on, and not on Vercel;
 *   - a server that only this computer can reach. "npm run dev" listens that way and then says so in
 *     SERVER_REACH; a server started differently doesn't qualify. This is what keeps other devices out,
 *     because the Host header below is whatever the sender writes in it;
 *   - a localhost address in the browser. That stops a website whose name was pointed at this computer.
 */
export function localUserAllowed(request: { headers: Headers; url?: string }): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.VERCEL || env("LOCAL_NO_SIGN_IN") !== "on") return false;
  if (env("SERVER_REACH") !== "this-computer") return false;
  const host = request.headers.get("host") ?? (request.url ? new URL(request.url).host : null);
  return isLocalHost(host);
}

/** The site's own address, for links in emails. A request's Host header can be forged, so prefer known ones. */
export function appUrl(fallback?: string): string | undefined {
  const known = env("APP_URL") ?? env("VERCEL_PROJECT_PRODUCTION_URL");
  if (!known) return fallback;
  return (/^https?:\/\//.test(known) ? known : `https://${known}`).replace(/\/+$/, "");
}

/** Cookies only travel over https, except on a production build tried out at http://localhost. */
export function secureCookies(): boolean {
  if (!isProduction()) return false;
  if (process.env.VERCEL) return true;
  return !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(env("APP_URL") ?? "");
}

export function authSecret(): string {
  const secret = env("AUTH_SECRET");
  if (secret && secret.length >= 32) return secret;
  if (isProduction()) throw new Error("AUTH_SECRET must be set to at least 32 random characters.");
  return secret ? secret.padEnd(32, "-") : "only-for-development-never-in-production";
}

/** Where to go after signing in: a page of this app, never another site. */
export function safeNext(next: string | string[] | null | undefined): string {
  const value = Array.isArray(next) ? next[0] : next;
  if (!value || !value.startsWith("/") || /^\/[/\\]/.test(value) || /[\\\u0000-\u001f]/.test(value)) return "/";
  if (/^\/(api|sign-in|sign-up|forgot-password|set-password)(\/|\?|$)/.test(value)) return "/";
  return value;
}
