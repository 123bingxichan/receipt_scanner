"use client";

import { useCallback, useEffect, useState } from "react";

/** fetch, with a message people can act on when there is no connection ("Load failed", says Safari). */
export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new Error("Can't reach the app. Check your connection and try again.");
  }
}

let returnTo: string | null = null;

/** Where to come back to if the session ends, when that isn't simply this page's address. Null to clear. */
export function setReturnTo(path: string | null) {
  returnTo = path;
}

/** Parse a JSON body, tolerating empty or non-JSON error responses. A session that ended goes to sign-in. */
export async function readJson<T = Record<string, unknown>>(res: Response): Promise<T & { error?: string }> {
  if (res.status === 401 && typeof window !== "undefined") {
    const here = returnTo ?? window.location.pathname + window.location.search;
    window.location.replace(`/sign-in?next=${encodeURIComponent(here)}`);
  }
  return res.json().catch(() => ({}) as T & { error?: string });
}

/** Send JSON and return the parsed body, throwing the API's error message on failure. */
export async function sendJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await apiFetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await readJson<T>(res);
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

/** Load JSON from an API route, with loading and error state and a reload function. */
export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(url));

  const reload = useCallback(async () => {
    if (!url) return;
    setLoading(true);
    try {
      const res = await apiFetch(url);
      const body = await readJson<T>(res);
      if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
      setData(body);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load data");
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}
