/** Small client for Google's Gemini API, shared by the item lookup and recipe costing. */

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY) && process.env.ITEM_LOOKUP !== "off";
}

/**
 * Send one prompt and return the reply text. Free keys: 3.5 Flash-Lite works without search; Google
 * Search (GEMINI_SEARCH=on) needs billing on new keys, and 2.5 Flash-Lite is closed to new users.
 */
export async function askGemini(prompt: string, options: { timeoutMs?: number } = {}): Promise<string> {
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      // The same question should get the same answer, so prices don't jump between runs.
      generationConfig: { temperature: 0 },
      ...(geminiSearchOn() ? { tools: [{ google_search: {} }] } : {})
    }),
    signal: AbortSignal.timeout(options.timeoutMs ?? 60_000)
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`Gemini returned ${response.status}: ${payload?.error?.message ?? "no details"}`);
  }
  return (payload?.candidates?.[0]?.content?.parts ?? []).map((part: { text?: string }) => part.text ?? "").join("");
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
