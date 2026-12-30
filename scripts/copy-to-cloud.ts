/**
 * npm run cloud:copy -- you@example.com
 *
 * Copies the receipts, photos, recipes and pantry on this computer into your account in the live app.
 * Create that account on the live site first. Nothing here is changed or removed, and running it again
 * only adds what is missing.
 */
import { PrismaClient } from "@prisma/client";
import { normalizeEmail } from "@/lib/auth/config";
import { copyPerson } from "@/lib/db/copy";
import { migrationDatabaseUrl, supabaseUrlFrom } from "@/lib/db/url.mjs";
import { cleanPhoto } from "@/lib/ocr/image";
import { imageTypeOf } from "@/lib/receipts/upload";
import { createLocalStorage } from "@/lib/storage";
import { createSupabaseStorage } from "@/lib/storage/supabase";
import { cloudSettings, localSettings, stop } from "./lib/settings";

const [address] = process.argv.slice(2);
if (!address?.includes("@")) stop("Say which account: npm run cloud:copy -- you@example.com");
const email = normalizeEmail(address);
const local = localSettings();
const cloud = cloudSettings();
const supabaseUrl = cloud.SUPABASE_URL || supabaseUrlFrom(cloud.DATABASE_URL);
if (!supabaseUrl || !cloud.SUPABASE_SECRET_KEY) stop('The live app\'s settings aren\'t complete. Run "npm run cloud:settings".');

const from = new PrismaClient({ datasourceUrl: local.DATABASE_URL, log: [] });
const to = new PrismaClient({ datasourceUrl: migrationDatabaseUrl(cloud.DATABASE_URL, cloud.DIRECT_URL), log: [] });

try {
  const source = await from.user.findUnique({ where: { email: local.DEFAULT_USER_EMAIL || "local@receipt-scan.dev" } });
  if (!source) stop("There is no local user on this computer, so there is nothing to copy.");
  const target = await to.user.findUnique({ where: { email }, include: { accounts: { select: { id: true } } } });
  if (!target?.accounts.length) stop("That account doesn't exist in the live app yet. Create it there first, then run this again.");

  const here = createLocalStorage(local.LOCAL_STORAGE_DIR || ".uploads");
  const there = createSupabaseStorage({ url: supabaseUrl, secretKey: cloud.SUPABASE_SECRET_KEY, bucket: cloud.SUPABASE_BUCKET || "receipts" });
  let missing = 0;
  const copied = await copyPerson({
    from,
    to,
    fromUserId: source.id,
    toUserId: target.id,
    copyPhoto: async (key) => {
      const original = await here.read(key).catch(() => null);
      if (!original) {
        missing++;
        return { imageUrl: key };
      }
      const bytes = await cleanPhoto(original, imageTypeOf(original) ?? "image/jpeg");
      const mimeType = "image/jpeg";
      return { imageUrl: await there.save({ userId: target.id, bytes, mimeType }), mimeType, sizeBytes: bytes.length };
    }
  });
  console.table(copied);
  if (missing) console.log(`${missing} photo(s) weren't on this computer any more; their receipts were copied without them.`);
  console.log("\nDone. Open the live app to see them.\n");
} catch (error) {
  stop(`Stopped: ${error instanceof Error ? error.message.split("\n").pop() : "unknown error"}\nIt is safe to run this again.`);
} finally {
  await Promise.all([from.$disconnect(), to.$disconnect()]);
}
