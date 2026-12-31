import { cleanPhoto } from "@/lib/ocr/image";
import { MAX_UPLOAD_BYTES, validateUpload } from "@/lib/receipts/validation";

const HEIC_BRANDS = ["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1"];

/**
 * What kind of photo this is, judged by its first bytes. The type the browser reports can't be trusted:
 * Windows doesn't know .heic files, so iPhone photos arrive from there with no type at all.
 */
export function imageTypeOf(bytes: Buffer): string | null {
  const text = (start: number, end: number) => bytes.toString("latin1", start, end);
  if (text(0, 3) === "\xff\xd8\xff") return "image/jpeg";
  if (text(0, 4) === "\x89PNG") return "image/png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  if (text(4, 8) === "ftyp" && HEIC_BRANDS.includes(text(8, 12))) return "image/heic";
  return null;
}

/** Check an uploaded photo and return it ready to store and read: always an upright JPEG with no hidden details. */
export async function readUpload(file: File): Promise<{ bytes: Buffer; mimeType: string } | { error: string }> {
  // Before reading it into memory.
  if (file.size > MAX_UPLOAD_BYTES) return { error: validateUpload({ type: "image/jpeg", size: file.size })! };
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = imageTypeOf(bytes) ?? "";
  const invalid = validateUpload({ type, size: file.size });
  if (invalid) return { error: invalid };
  try {
    return { bytes: await cleanPhoto(bytes, type), mimeType: "image/jpeg" };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "This photo could not be read." };
  }
}
