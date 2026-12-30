import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { googleConfigured, localUserAllowed } from "@/lib/auth/config";

/** Reachable without signing in. Everything else, including pages and APIs added later, is not. */
const PUBLIC_PAGES = new Set(["/sign-in", "/sign-up", "/forgot-password", "/set-password"]);
const PUBLIC_FILES = new Set(["/manifest.webmanifest", "/sw.js", "/offline.html", "/robots.txt", "/favicon.ico"]);

const isPublic = (path: string) =>
  PUBLIC_PAGES.has(path) || PUBLIC_FILES.has(path) || path.startsWith("/icons/") || path.startsWith("/api/auth/");

/**
 * First gate: turn away requests that carry no session at all, and set the content security policy.
 * It only looks for the cookie. Whether the session is real is checked against the database by
 * requirePageUser (pages) and withApiErrors (APIs), so a made-up cookie gets no further than those.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!isPublic(pathname) && !getSessionCookie(request, { cookiePrefix: "receipt-scan" }) && !localUserAllowed(request)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sign in to continue." }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
    }
    const signIn = new URL("/sign-in", request.url);
    if (pathname !== "/") signIn.searchParams.set("next", pathname + search);
    return NextResponse.redirect(signIn);
  }

  if (pathname.startsWith("/api/")) return NextResponse.next();

  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

function contentSecurityPolicy(nonce: string): string {
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    // Only scripts Next.js marked with this response's nonce run, so injected ones don't. Dev tools need eval.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // Components set style attributes, which a nonce can't cover.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    `form-action 'self'${googleConfigured() ? " https://accounts.google.com" : ""}`,
    "frame-ancestors 'none'"
  ].join("; ");
}

export const config = {
  // Everything except Next.js's own static files.
  matcher: ["/((?!_next/static/|_next/image).*)"]
};
