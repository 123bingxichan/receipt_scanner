import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localUserAllowed, safeNext, secureCookies } from "@/lib/auth/config";
import { devServer } from "@/scripts/lib/dev-server.mjs";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const from = (host: string) => ({ headers: new Headers({ host }) });

describe("using the app without signing in", () => {
  it("works only on this computer, in development, when asked for", () => {
    vi.stubEnv("LOCAL_NO_SIGN_IN", "on");
    expect(localUserAllowed(from("localhost:3000"))).toBe(true);
    for (const host of ["192.168.1.20:3000", "receipts.example.com", "localhost.evil.example", "evil.example:3000", ""]) {
      expect([host, localUserAllowed(from(host))]).toEqual([host, false]);
    }
    for (const value of ["", "off", "true", "1"]) {
      vi.stubEnv("LOCAL_NO_SIGN_IN", value);
      expect(localUserAllowed(from("localhost:3000"))).toBe(false);
    }
  });

  it("is refused by a server that other devices might reach, whatever the Host header claims", () => {
    vi.stubEnv("LOCAL_NO_SIGN_IN", "on");
    for (const reach of ["", "network", "yes"]) {
      vi.stubEnv("SERVER_REACH", reach);
      expect([reach, localUserAllowed(from("localhost:3000"))]).toEqual([reach, false]);
    }
  });

  it("goes with a dev server that listens on this computer only, unless told otherwise", () => {
    expect(JSON.parse(readFileSync("package.json", "utf8")).scripts.dev).toBe("node scripts/dev.mjs");
    expect(devServer(["--port", "3003"])).toEqual({
      args: ["dev", "--turbopack", "-H", "localhost", "--port", "3003"],
      env: { SERVER_REACH: "this-computer" }
    });
    for (const extra of [["-H", "0.0.0.0"], ["-H0.0.0.0"], ["--hostname", "0.0.0.0"], ["--hostname=0.0.0.0"], ["--host", "::"], ["--port", "3003", "-H", "10.0.0.5"]]) {
      expect([extra, devServer(extra).env.SERVER_REACH]).toEqual([extra, "network"]);
    }
  });

  it("can't be turned on in a production build or on Vercel", () => {
    vi.stubEnv("LOCAL_NO_SIGN_IN", "on");
    vi.stubEnv("VERCEL", "1");
    expect(localUserAllowed(from("localhost:3000"))).toBe(false);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(localUserAllowed(from("localhost:3000"))).toBe(false);
  });

  it("never sends the session over plain http in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(secureCookies()).toBe(true);
    vi.stubEnv("APP_URL", "http://receipts.example.com");
    expect(secureCookies()).toBe(true);
    vi.stubEnv("APP_URL", "http://localhost:3003");
    expect(secureCookies()).toBe(false);
    vi.stubEnv("VERCEL", "1");
    expect(secureCookies()).toBe(true);
  });
});

describe("where sign-in goes next", () => {
  it("stays on this site", () => {
    expect(safeNext("/receipts?x=1")).toBe("/receipts?x=1");
    for (const next of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/\t/evil.example", "/api/auth/sign-out", "/sign-in", "", undefined]) {
      expect([next, safeNext(next)]).toEqual([next, "/"]);
    }
  });
});

describe("the development server", () => {
  /** What Next.js does with a connection to its live-reload channel, given this app's settings. */
  async function isRefused(origin: string) {
    const { blockCrossSite } = await import("next/dist/server/lib/router-utils/block-cross-site");
    const { default: config } = await import("@/next.config");
    const end = vi.fn();
    const request = { url: "/_next/webpack-hmr", headers: { origin } } as unknown as IncomingMessage;
    return blockCrossSite(request, { end } as unknown as Duplex, config.allowedDevOrigins, "127.0.0.1");
  }

  it("refuses its live-reload channel to other sites open in the same browser", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const origin of ["https://evil.example", "http://localhost.evil.example:3000"]) expect([origin, await isRefused(origin)]).toEqual([origin, true]);
    for (const origin of ["http://localhost:3000", "http://127.0.0.1:3000"]) expect([origin, await isRefused(origin)]).toEqual([origin, false]);
  });
});
