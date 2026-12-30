import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { supabaseUrlFrom } from "@/lib/db/url.mjs";
import { newKey } from "@/lib/storage/key";
import { createSupabaseStorage } from "@/lib/storage/supabase";

export { extensionFor } from "@/lib/storage/key";

export interface StorageAdapter {
  save(input: { userId: string; bytes: Buffer; mimeType: string }): Promise<string>;
  read(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

export function createLocalStorage(root: string): StorageAdapter {
  const resolve = (key: string) => {
    const full = path.resolve(root, key);
    if (!full.startsWith(path.resolve(root) + path.sep)) {
      throw new Error("Invalid storage key");
    }
    return full;
  };
  return {
    async save({ userId, bytes, mimeType }) {
      const key = newKey(userId, mimeType);
      const full = resolve(key);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, bytes);
      return key;
    },
    read: async (key) => readFile(resolve(key)),
    remove: async (key) => unlink(resolve(key)).catch(() => undefined)
  };
}

const setting = (name: string) => process.env[name]?.trim() || undefined;

/** "local" (a folder on this computer) or "supabase". Vercel has no lasting disk, so it always means Supabase there. */
function provider(): string {
  if (process.env.VERCEL) return "supabase";
  return setting("STORAGE_PROVIDER") ?? "local";
}

const supabaseUrl = () => setting("SUPABASE_URL")?.replace(/\/+$/, "") ?? supabaseUrlFrom(process.env.DATABASE_URL);

/** What is wrong with the photo storage settings, in words, or null. */
export function storageProblem(): string | null {
  if (provider() !== "supabase") return null;
  if (!supabaseUrl()) return "SUPABASE_URL is missing. It looks like https://abcdefgh.supabase.co.";
  const key = setting("SUPABASE_SECRET_KEY");
  if (!key) return "SUPABASE_SECRET_KEY is missing, so photos can't be stored.";
  if (key.startsWith("sb_publishable_")) return "SUPABASE_SECRET_KEY holds the publishable key. Use the one that starts with sb_secret_.";
  return null;
}

export function getStorage(): StorageAdapter {
  const name = provider();
  if (name === "supabase") {
    const problem = storageProblem();
    if (problem) throw new Error(problem);
    return createSupabaseStorage({
      url: supabaseUrl()!,
      secretKey: setting("SUPABASE_SECRET_KEY")!,
      bucket: setting("SUPABASE_BUCKET") ?? "receipts"
    });
  }
  if (name !== "local") {
    throw new Error(`STORAGE_PROVIDER "${name}" is not implemented yet (only "local" and "supabase").`);
  }
  return createLocalStorage(setting("LOCAL_STORAGE_DIR") ?? path.join(process.cwd(), ".uploads"));
}
