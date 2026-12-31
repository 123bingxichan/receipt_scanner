import type { StorageAdapter } from "@/lib/storage";
import { newKey } from "@/lib/storage/key";

export interface SupabaseStorageOptions {
  /** https://<project>.supabase.co */
  url: string;
  /** The project's secret key (sb_secret_...). It can read everything in storage, so it stays on the server. */
  secretKey: string;
  bucket: string;
}

/** Buckets already checked by this server instance. */
const checked = new Set<string>();

/**
 * Photos in a private Supabase Storage bucket, reached only from the server. The browser never gets a
 * storage address: photos are served by /api/receipts/:id/image, to their owner.
 */
export function createSupabaseStorage({ url, secretKey, bucket }: SupabaseStorageOptions): StorageAdapter {
  const call = (path: string, init: RequestInit & { headers?: Record<string, string> } = {}) =>
    fetch(`${url}/storage/v1${path}`, {
      ...init,
      // The same two headers Supabase's own library sends; a new-style secret key is accepted in the second
      // one only when it equals the first.
      headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}`, ...init.headers },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30_000)
    });

  /** Only the kind of failure: replies can repeat the path, which names the user. */
  const fail = (what: string, response: Response) => new Error(`Photo storage: ${what} failed with status ${response.status}`);

  const objectPath = (key: string) => {
    if (!/^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.[a-z]+$/.test(key)) throw new Error("Invalid storage key");
    return `/object/${encodeURIComponent(bucket)}/${key}`;
  };

  /** Create the bucket the first time, and refuse to put receipts in a public one. */
  async function ensurePrivateBucket() {
    const id = `${url}/${bucket}`;
    if (checked.has(id)) return;
    const found = await call(`/bucket/${encodeURIComponent(bucket)}`);
    if (found.ok) {
      const { public: isPublic } = (await found.json()) as { public?: boolean };
      if (isPublic !== false) throw new Error(`Photo storage: the "${bucket}" bucket is public. Make it private in Supabase first.`);
    } else {
      // Supabase answers 400 (with "404" inside) for a bucket that doesn't exist.
      if (found.status !== 404 && found.status !== 400) throw fail("looking up the bucket", found);
      const made = await call("/bucket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: bucket,
          name: bucket,
          public: false,
          file_size_limit: 10 * 1024 * 1024,
          allowed_mime_types: ["image/jpeg", "image/png", "image/webp"]
        })
      });
      // 409: another request created it a moment ago.
      if (!made.ok && made.status !== 409) throw fail("creating the bucket", made);
    }
    checked.add(id);
  }

  return {
    async save({ userId, bytes, mimeType }) {
      await ensurePrivateBucket();
      const key = newKey(userId, mimeType);
      const response = await call(objectPath(key), {
        method: "POST",
        headers: { "Content-Type": mimeType, "x-upsert": "false", "Cache-Control": "no-store" },
        body: new Uint8Array(bytes)
      });
      if (!response.ok) throw fail("saving a photo", response);
      return key;
    },
    async read(key) {
      const response = await call(objectPath(key));
      if (!response.ok) throw fail("reading a photo", response);
      return Buffer.from(await response.arrayBuffer());
    },
    async remove(key) {
      const response = await call(objectPath(key), { method: "DELETE" });
      if (response.ok || response.status === 404) return;
      const body = (await response.json().catch(() => null)) as { statusCode?: string } | null;
      if (String(body?.statusCode) !== "404") throw fail("deleting a photo", response);
    }
  };
}
