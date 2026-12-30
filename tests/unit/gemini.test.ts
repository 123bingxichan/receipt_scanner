import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askGemini } from "@/lib/gemini";
import { estimateRecipe } from "@/lib/recipes/estimate";

const FIRST = "gemini-3.5-flash-lite";
const SECOND = "gemini-3.1-flash-lite";

const good = (text = "hello") => () => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
const refused = (status: number, error: object = { message: "no" }) => () => Response.json({ error }, { status });
const overloaded = refused(503, { code: 503, status: "UNAVAILABLE", message: "high demand" });
const dropped = () => {
  throw new TypeError("fetch failed");
};
/** Never answers; ends only when it is cut off. */
const hangs = (signal: AbortSignal) =>
  new Promise<Response>((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
const limited = (quotaId: string, retryDelay?: string) =>
  refused(429, {
    code: 429,
    status: "RESOURCE_EXHAUSTED",
    message: "quota",
    details: [
      { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId }] },
      ...(retryDelay ? [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay }] : [])
    ]
  });

type Step = (signal: AbortSignal) => Response | Promise<Response>;
let asked: string[];

/** Answer the calls with these steps in turn; the last one repeats. */
function gemini(...steps: Step[]) {
  asked = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    asked.push(/models\/(.+):/.exec(url)![1]);
    return steps[Math.min(asked.length, steps.length) - 1](init.signal!);
  });
}

/** Ask, letting every wait pass at once. */
async function ask(options?: { budgetMs?: number }) {
  const started = Date.now();
  const outcome = askGemini("prompt", options).then(
    (text) => ({ text, error: "", took: Date.now() - started }),
    (error: Error) => ({ text: null, error: error.message, took: Date.now() - started })
  );
  await vi.runAllTimersAsync();
  return { ...(await outcome), models: asked };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_MODEL", "");
  vi.stubEnv("GEMINI_FALLBACK_MODEL", "");
  vi.stubEnv("ITEM_LOOKUP", "auto");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("askGemini", () => {
  it("asks once when all is well", async () => {
    gemini(good());
    expect(await ask()).toMatchObject({ text: "hello", models: [FIRST], took: 0 });
  });

  it.each([
    ["an overloaded model", overloaded],
    ["a server error", refused(500)],
    ["a dropped connection", dropped],
    ["a reply that breaks off", () => new Response('{"candidates": [')]
  ])("tries again after %s, a moment later", async (_name, failure) => {
    gemini(failure, good());
    const result = await ask();
    expect(result).toMatchObject({ text: "hello", models: [FIRST, FIRST] });
    expect(result.took).toBeGreaterThanOrEqual(500);
    expect(result.took).toBeLessThanOrEqual(1_500);
  });

  it("turns to the second model when the first stays overloaded", async () => {
    gemini(overloaded, overloaded, good("from the second"));
    expect(await ask()).toMatchObject({ text: "from the second", models: [FIRST, FIRST, SECOND] });
  });

  it("gives up after two tries of each, saying what went wrong", async () => {
    gemini(overloaded);
    const { error, models, took } = await ask();
    expect(models).toEqual([FIRST, FIRST, SECOND, SECOND]);
    expect(error).toContain(`${FIRST} returned 503: high demand`);
    expect(error).toContain(`${SECOND} returned 503: high demand`);
    expect(took).toBeLessThan(5_000);
  });

  it.each([400, 403, 404])("does not try again after a %i, which would only fail the same way", async (status) => {
    gemini(refused(status));
    expect(await ask()).toMatchObject({ text: null, models: [FIRST] });
  });

  it("waits out a 429 when Google asks for a short wait", async () => {
    gemini(limited("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "2s"), good());
    const result = await ask();
    expect(result).toMatchObject({ text: "hello", models: [FIRST, FIRST] });
    expect(result.took).toBeGreaterThanOrEqual(2_000);
    expect(result.took).toBeLessThanOrEqual(2_500);
  });

  it.each([
    ["the wait is long", limited("GenerateRequestsPerMinutePerProjectPerModel-FreeTier", "38s")],
    ["no wait is given", limited("GenerateRequestsPerMinutePerProjectPerModel-FreeTier")],
    ["the day's quota is used up, whatever the wait", limited("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "2s")],
    ["the day's quota is used up, in the newer format", refused(429, { code: "quota_exceeded", message: "quota" })]
  ])("stops at a 429 when %s", async (_name, failure) => {
    gemini(failure);
    expect(await ask()).toMatchObject({ text: null, models: [FIRST], took: 0 });
  });

  it("cuts off a model that hangs, leaving time for the other", async () => {
    gemini(hangs, good("just in time"));
    const result = await ask({ budgetMs: 15_000 });
    expect(result).toMatchObject({ text: "just in time", models: [FIRST, SECOND], took: 10_000 });
  });

  it("never runs over its budget", async () => {
    gemini(hangs);
    const { error, models, took } = await ask({ budgetMs: 15_000 });
    expect(models).toEqual([FIRST, SECOND]);
    expect(took).toBe(15_000);
    expect(error).toContain("took longer than");

    // Slow failures use the time up too: no try starts after it.
    const slowlyRefuses: Step = (signal) =>
      Promise.race([hangs(signal), new Promise<Response>((resolve) => setTimeout(() => resolve(overloaded()), 4_000))]);
    gemini(slowlyRefuses);
    expect((await ask({ budgetMs: 10_000 })).took).toBeLessThanOrEqual(10_000);
  });

  it("uses the models that are set, and only one when both are the same", async () => {
    vi.stubEnv("GEMINI_MODEL", "model-a");
    vi.stubEnv("GEMINI_FALLBACK_MODEL", "model-b");
    gemini(overloaded);
    expect((await ask()).models).toEqual(["model-a", "model-a", "model-b", "model-b"]);
    vi.stubEnv("GEMINI_FALLBACK_MODEL", "model-a");
    gemini(overloaded);
    expect((await ask()).models).toEqual(["model-a", "model-a"]);
  });
});

describe("recipe costing on a bad day", () => {
  const cost = async () => {
    const estimate = estimateRecipe("2 cups flour", []);
    await vi.runAllTimersAsync();
    return estimate;
  };
  const row = JSON.stringify([
    { i: 0, match: null, grams: 250, store: { store: "Safeway", package: "5 lb bag", price: 5, package_grams: 2268 } }
  ]);

  it("gets its prices on the second try", async () => {
    gemini(overloaded, good(row));
    expect(await cost()).toMatchObject({ usedGemini: true, ingredients: [{ source: { by: "gemini", priceCents: 500 } }] });
  });

  it("still falls back to built-in prices when Gemini never answers", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    gemini(overloaded);
    expect(await cost()).toMatchObject({ usedGemini: false, unpriced: 0, ingredients: [{ source: { by: "builtin" } }] });
  });
});
