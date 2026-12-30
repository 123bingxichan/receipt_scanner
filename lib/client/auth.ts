/** Calls to the sign-in API. Plain fetches: the pages need only a handful of its endpoints. */
export async function authRequest(path: string, body: Record<string, unknown> = {}): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error("Can't reach the app. Check your connection and try again.");
  }
  if (response.ok) return;
  const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
  if (response.status === 429) throw new Error(data.message?.includes("min") ? data.message : "Too many attempts. Wait a few minutes, then try again.");
  throw new Error(data.message ?? data.error ?? "That didn't work. Try again.");
}

/** Leave this page for good: a full load, so nothing from the last person stays in memory. */
export function leaveTo(path: string) {
  window.location.replace(path);
}
