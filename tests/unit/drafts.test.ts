import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authRequest, refreshSession } from "@/lib/client/auth";
import { claimDrafts, draftKey, store, stored } from "@/lib/client/drafts";
import { sendJson, setReturnTo } from "@/lib/client/fetch";

/** Just enough of a browser: a localStorage whose keys are its own properties, and an address. */
class FakeStorage {
  [key: string]: unknown;
  getItem(key: string) {
    return Object.hasOwn(this, key) ? (this[key] as string) : null;
  }
  setItem(key: string, value: string) {
    this[key] = value;
  }
  removeItem(key: string) {
    delete this[key];
  }
}

const replace = vi.fn();
const reply = (status: number, body: unknown) => vi.fn(async () => Response.json(body, { status }));
const draft = draftKey("r1");

beforeEach(() => {
  replace.mockClear();
  vi.stubGlobal("window", { localStorage: new FakeStorage(), location: { pathname: "/scan", search: "", replace } });
  claimDrafts("ann");
  store(draft, "{}");
  store("swipe-hint-seen", "1");
});
afterEach(() => {
  setReturnTo(null);
  vi.unstubAllGlobals();
});

describe("unsaved review edits", () => {
  it("survive a session that ends in the middle of a review, and signing in returns to it", async () => {
    setReturnTo("/scan?id=r1");
    vi.stubGlobal("fetch", reply(401, { error: "Sign in to continue" }));
    await expect(sendJson("/api/receipts/r1", "PATCH", {})).rejects.toThrow("Sign in to continue");
    expect(replace).toHaveBeenCalledWith("/sign-in?next=%2Fscan%3Fid%3Dr1");
    expect(stored(draft)).toBe("{}");

    // On the sign-in page nobody is signed in yet; then the same person is.
    vi.stubGlobal("fetch", reply(200, null));
    await refreshSession();
    expect(stored(draft)).toBe("{}");
    vi.stubGlobal("fetch", reply(200, { user: { id: "ann" } }));
    await refreshSession();
    expect(stored(draft)).toBe("{}");
  });

  it("are dropped when someone else signs in on this device", async () => {
    vi.stubGlobal("fetch", reply(200, { user: { id: "bob" } }));
    await refreshSession();
    expect(stored(draft)).toBeNull();
    expect(stored("swipe-hint-seen")).toBe("1");
  });

  it.each(["sign-out", "delete-user"])("are dropped by %s, once it worked", async (path) => {
    vi.stubGlobal("fetch", reply(500, {}));
    await expect(authRequest(path)).rejects.toThrow();
    expect(stored(draft)).toBe("{}");
    vi.stubGlobal("fetch", reply(200, { success: true }));
    await authRequest(path);
    expect(stored(draft)).toBeNull();
  });

  it("aren't written again by a tab left open after someone else signs in, or signs out, in another one", async () => {
    vi.resetModules();
    const otherTab = await import("@/lib/client/drafts");
    otherTab.claimDrafts("bob");
    store(draft, "ann's");
    expect(stored(draft)).toBeNull();
    // Opening Ann's tab again finds Bob signed in, but what is on its screen is still Ann's.
    claimDrafts("bob");
    store(draft, "ann's");
    expect(stored(draft)).toBeNull();
    otherTab.store(draftKey("r2"), "bob's");
    expect(stored(draftKey("r2"))).toBe("bob's");

    otherTab.claimDrafts("ann");
    store(draft, "ann's");
    expect(stored(draft)).toBe("ann's");
    otherTab.forgetDrafts();
    store(draft, "ann's");
    expect(stored(draft)).toBeNull();
  });

  it("don't matter to a browser that blocks storage", () => {
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new Error("blocked");
      }
    });
    expect(() => claimDrafts("ann")).not.toThrow();
    expect(stored(draft)).toBeNull();
  });
});
