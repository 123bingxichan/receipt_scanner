import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { importFile, METHODS, pageFiles, routeFiles, urlOf } from "../helpers/routes";

/**
 * Finds every page and API route on disk and tries each without signing in. A new one that forgets to
 * check who is asking fails here. If it is meant to be public, add it below and to middleware.ts.
 */
const PUBLIC_ROUTES = ["app/api/auth/[...all]/route.ts"];
const PUBLIC_PAGES = ["app/forgot-password/page.tsx", "app/set-password/page.tsx", "app/sign-in/page.tsx", "app/sign-up/page.tsx"];

const signedOut = new Headers({ host: "receipts.example.com" });
vi.mock("next/headers", () => ({ headers: async () => signedOut }));

beforeAll(() => {
  vi.stubEnv("LOCAL_NO_SIGN_IN", "off");
  vi.stubEnv("ALLOWED_EMAILS", "owner@example.com");
});
afterAll(() => vi.unstubAllEnvs());

const request = (url: string, method: string, headers: Record<string, string> = {}) =>
  new NextRequest(`https://receipts.example.com${url}`, { method, headers: { host: "receipts.example.com", ...headers } });
const context = { params: Promise.resolve({ id: "x1" }) };
type Handler = (request: NextRequest, context: unknown) => Promise<Response>;

describe("API routes", () => {
  const files = routeFiles();

  it("finds the routes", () => {
    expect(files).toEqual(expect.arrayContaining([...PUBLIC_ROUTES, "app/api/receipts/route.ts", "app/api/receipts/[id]/image/route.ts"]));
  });

  const cookie = "receipt-scan.session_token=made-up.signature; __Secure-receipt-scan.session_token=made-up.signature";
  const madeUp: Array<Record<string, string>> = [{}, { cookie }];
  const foreign: Array<Record<string, string>> = [
    { origin: "https://evil.example" },
    { origin: "https://other.example.com" },
    { origin: "null" },
    { "sec-fetch-site": "same-site" }
  ];

  describe.each(files.filter((f) => !PUBLIC_ROUTES.includes(f)))("%s", (file) => {
    it("answers 401 to every method without a session, before looking at the request", async () => {
      const route = await importFile(file);
      const methods = METHODS.filter((m) => m in route);
      expect(methods.length).toBeGreaterThan(0);
      for (const method of methods) {
        for (const headers of madeUp) {
          const response = await (route[method] as Handler)(request(urlOf(file), method, headers), context);
          expect([method, response.status]).toEqual([method, 401]);
          expect(await response.json()).toEqual({ error: "Sign in to continue." });
          expect(response.headers.get("cache-control")).toBe("private, no-store");
        }
      }
    });

    it("refuses changes sent from other websites", async () => {
      const route = await importFile(file);
      for (const method of METHODS.filter((m) => m in route && m !== "GET")) {
        for (const headers of foreign) {
          const response = await (route[method] as Handler)(request(urlOf(file), method, headers), context);
          expect([method, response.status]).toEqual([method, 403]);
        }
      }
    });
  });

  it("puts a limit on every route that can spend the OCR or Gemini quota", async () => {
    const { readFileSync } = await import("node:fs");
    const spends = files.filter((f) => /getOcrProvider|enrichReceipt|estimateRecipe|askGemini|identifyItems/.test(readFileSync(f, "utf8")));
    expect(spends.length).toBeGreaterThan(3);
    for (const file of spends) expect([file, /\{ limit: "(scan|estimate)" \}/.test(readFileSync(file, "utf8"))]).toEqual([file, true]);
  });
});

describe("pages", () => {
  const files = pageFiles();

  it("finds the pages", () => {
    expect(files).toEqual(expect.arrayContaining([...PUBLIC_PAGES, "app/page.tsx", "app/scan/page.tsx"]));
  });

  it.each(files.filter((f) => !PUBLIC_PAGES.includes(f)))("%s sends signed-out visitors to sign in", async (file) => {
    const page = (await importFile(file)).default as (props: unknown) => Promise<unknown>;
    const props = { params: Promise.resolve({ id: "x1" }), searchParams: Promise.resolve({}) };
    const outcome = await Promise.resolve()
      .then(() => page(props))
      .then(() => "was shown", (error: { digest?: string }) => error.digest ?? String(error));
    expect(outcome).toMatch(/^NEXT_REDIRECT;[^;]+;\/sign-in(\?next=|;)/);
  });
});

describe("middleware", () => {
  it("lets nobody without a session cookie past, except to the public pages", async () => {
    const { middleware } = await import("@/middleware");
    const go = (url: string) => middleware(request(url, "GET"));

    for (const file of routeFiles().filter((f) => !PUBLIC_ROUTES.includes(f))) expect([file, go(urlOf(file)).status]).toEqual([file, 401]);
    expect(go("/api/something-new").status).toBe(401);

    for (const file of pageFiles().filter((f) => !PUBLIC_PAGES.includes(f))) {
      const response = go(urlOf(file));
      expect([file, response.status]).toEqual([file, 307]);
      expect(new URL(response.headers.get("location")!).pathname).toBe("/sign-in");
    }
    expect(go("/something-new?a=1").headers.get("location")).toBe("https://receipts.example.com/sign-in?next=%2Fsomething-new%3Fa%3D1");

    for (const file of PUBLIC_PAGES) expect([file, go(urlOf(file)).headers.get("x-middleware-next")]).toEqual([file, "1"]);
    for (const url of ["/sw.js", "/offline.html", "/manifest.webmanifest", "/icons/apple-touch-icon.png", "/fonts/red-hat-text.woff2", "/api/auth/get-session"]) {
      expect([url, go(url).headers.get("x-middleware-next")]).toEqual([url, "1"]);
    }
  });

  it("allows only scripts carrying a nonce that changes every time", async () => {
    const { middleware } = await import("@/middleware");
    const policies = [1, 2].map(() => middleware(request("/sign-in", "GET")).headers.get("content-security-policy")!);
    const nonces = policies.map((p) => p.match(/script-src 'self' 'nonce-([^']+)' 'strict-dynamic'/)?.[1]);
    expect(nonces[0]).toBeTruthy();
    expect(nonces[0]).not.toBe(nonces[1]);
    expect(policies[0]).toContain("frame-ancestors 'none'");
    expect(policies[0]).not.toMatch(/script-src[^;]*unsafe-inline/);
  });
});
