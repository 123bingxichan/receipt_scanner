import { afterEach, describe, expect, it, vi } from "vitest";
import { getStorage } from "@/lib/storage";
import { createSupabaseStorage } from "@/lib/storage/supabase";
import { fakeSupabase } from "../helpers/fake-supabase";

const secretKey = "sb_secret_test";
let fake: Awaited<ReturnType<typeof fakeSupabase>> | undefined;
afterEach(async () => {
  vi.unstubAllEnvs();
  await fake?.close();
  fake = undefined;
});

describe("photos in Supabase Storage", () => {
  it("creates a private bucket once, then saves, reads and removes a photo", async () => {
    fake = await fakeSupabase({ secretKey });
    const storage = createSupabaseStorage({ url: fake.url, secretKey, bucket: "receipts" });
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
    const key = await storage.save({ userId: "user1", bytes, mimeType: "image/jpeg" });
    expect(key).toMatch(/^user1\/[\w-]+\.jpg$/);
    expect(fake.buckets.receipts).toEqual({ public: false });
    expect(await storage.read(key)).toEqual(bytes);

    await storage.save({ userId: "user1", bytes, mimeType: "image/jpeg" });
    expect(fake.requests.filter((r) => r.includes("/bucket"))).toHaveLength(2);

    await storage.remove(key);
    await storage.remove(key); // already gone is fine
    await expect(storage.read(key)).rejects.toThrow(/status 400/);
  });

  it("refuses to put receipts in a public bucket", async () => {
    fake = await fakeSupabase({ secretKey, buckets: { receipts: { public: true } } });
    const storage = createSupabaseStorage({ url: fake.url, secretKey, bucket: "receipts" });
    await expect(storage.save({ userId: "u", bytes: Buffer.from("x"), mimeType: "image/jpeg" })).rejects.toThrow(/public/);
    expect(fake.objects.size).toBe(0);
  });

  it("refuses keys that reach outside a person's folder, and fails loudly on a bad secret", async () => {
    fake = await fakeSupabase({ secretKey });
    const storage = createSupabaseStorage({ url: fake.url, secretKey, bucket: "receipts" });
    for (const key of ["../other/x.jpg", "u/../../bucket", "u/x.jpg?download", "x.jpg", "/u/x.jpg", "u/%2e%2e/x.jpg"]) {
      await expect(storage.read(key)).rejects.toThrow("Invalid storage key");
      await expect(storage.remove(key)).rejects.toThrow("Invalid storage key");
    }
    expect(fake.requests).toHaveLength(0);
    const wrong = createSupabaseStorage({ url: fake.url, secretKey: "sb_secret_wrong", bucket: "receipts" });
    const error = await wrong.save({ userId: "u", bytes: Buffer.from("x"), mimeType: "image/jpeg" }).catch((e: Error) => e);
    expect(String(error)).toMatch(/status 403/);
    expect(String(error)).not.toContain("sb_secret");
  });

  it("is always used on Vercel, and says what is missing", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("STORAGE_PROVIDER", "local");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.stubEnv("DATABASE_URL", "postgresql://postgres.abcdefgh:x@aws-0-us-west-1.pooler.supabase.com:6543/postgres");
    expect(() => getStorage()).toThrow(/SUPABASE_SECRET_KEY is missing/);
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_publishable_x");
    expect(() => getStorage()).toThrow(/publishable key/);
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
    expect(() => getStorage()).not.toThrow();
  });
});
