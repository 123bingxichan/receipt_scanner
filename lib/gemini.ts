/** Small client for Google's Gemini API, shared by the item lookup and recipe costing. */

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY) && process.env.ITEM_LOOKUP !== "off";
}

/** Tries per model, counting the first. */
const TRIES = 2;
/** A 429 is waited out only when Google asks for no more than this. */
const SHORT_WAIT_MS = 5_000;

/**
 * Send one prompt and return the reply text, all within `budgetMs`. When the model is overloaded or the connection
 * drops, try once more after a short wait, then turn to a second model; a third of the time is kept for that one.
 * Throws when neither answers, or at once when trying again can't help (bad key, quota used up).
 *
 * Free keys: 3.5 and 3.1 Flash-Lite work without search and answer in a few seconds (Helium took 26; Google may
 * retire 3.1 from May 2027). Google Search (GEMINI_SEARCH=on) needs billing on new keys.
 */
export async function askGemini(prompt: string, { budgetMs = 60_000 } = {}): Promise<string> {
  const first = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const second = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.1-flash-lite";
  const deadline = Date.now() + budgetMs;
  const failures: string[] = [];

  for (const model of new Set([first, second])) {
    const until = model === first && second !== first ? deadline - budgetMs / 3 : deadline;
    for (let attempt = 1; attempt <= TRIES && Date.now() < until; attempt++) {
      try {
        return await ask(model, prompt, until - Date.now());
      } catch (error) {
        if (!(error instanceof GeminiError)) throw error;
        failures.push(error.message);
        if (error.retry === "never") throw new Error(failures.join("; "));
        const wait = error.waitMs ?? 1_000 * attempt * (0.5 + Math.random());
        // A model that let the time run out is too slow today; the other one may not be.
        if (error.retry === "elsewhere" || attempt === TRIES || Date.now() + wait >= until) break;
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  }
  throw new Error(failures.join("; ") || "Gemini had no time to answer");
}

class GeminiError extends Error {
  constructor(
    message: string,
    /** Whether to ask again: the same model, only another one, or not at all. */
    readonly retry: "same" | "elsewhere" | "never",
    /** How long Google asked to wait, if it did. */
    readonly waitMs?: number
  ) {
    super(message);
  }
}

async function ask(model: string, prompt: string, timeoutMs: number): Promise<string> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        // The same question should get the same answer, so prices don't jump between runs.
        generationConfig: { temperature: 0 },
        ...(geminiSearchOn() ? { tools: [{ google_search: {} }] } : {})
      }),
      signal: abort.signal
    });
    // An error page may not be JSON; a good reply that breaks off is a connection problem.
    const payload = response.ok ? await response.json() : await response.json().catch(() => null);
    if (!response.ok) throw refusal(model, response.status, payload?.error);
    return (payload?.candidates?.[0]?.content?.parts ?? []).map((part: { text?: string }) => part.text ?? "").join("");
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    if (abort.signal.aborted) throw new GeminiError(`${model} took longer than ${Math.round(timeoutMs / 1000)} s`, "elsewhere");
    throw new GeminiError(`${model} could not be reached: ${error instanceof Error ? error.message : error}`, "same");
  } finally {
    clearTimeout(timer);
  }
}

interface ErrorBody {
  code?: number | string;
  message?: string;
  details?: Array<{ retryDelay?: string; violations?: Array<{ quotaId?: string }> }>;
}

function refusal(model: string, status: number, body?: ErrorBody): GeminiError {
  const message = `${model} returned ${status}: ${body?.message ?? "no details"}`;
  if (status === 408 || status >= 500) return new GeminiError(message, "same");
  if (status !== 429) return new GeminiError(message, "never");
  const details = Array.isArray(body?.details) ? body.details : [];
  // Google suggests a wait even when the day's quota is gone, so look at which limit was hit first.
  const usedUp = body?.code === "quota_exceeded" || details.some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? "")));
  const seconds = Number(details.find((d) => d.retryDelay)?.retryDelay?.replace(/s$/, "") ?? NaN);
  const short = !usedUp && seconds * 1000 <= SHORT_WAIT_MS;
  return short ? new GeminiError(message, "same", seconds * 1000 + Math.random() * 500) : new GeminiError(message, "never");
}

export function geminiSearchOn(): boolean {
  return process.env.GEMINI_SEARCH === "on";
}

/** The JSON array in a model reply, ignoring prose or code fences around it; null if there is none. */
export function jsonArrayIn(text: string): unknown[] | null {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1));
    return Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
