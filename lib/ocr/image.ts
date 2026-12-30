import decodeHeic from "heic-decode";
import sharp from "sharp";

/** OCR.space rejects files over 1 MB on the free plan. */
const MAX_OCR_BYTES = 1_000_000;

/** iPhones save photos as HEIC, which neither sharp, the OCR service nor most browsers can open. */
export async function heicToJpeg(bytes: Buffer): Promise<Buffer> {
  try {
    const { width, height, data } = await decodeHeic({ buffer: bytes });
    const pixels = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    return await sharp(pixels, { raw: { width, height, channels: 4 } })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch {
    throw new Error("This HEIC photo could not be read. Save it as JPEG (or take a screenshot of it) and upload that.");
  }
}

/**
 * Make a photo readable for OCR. Phones store photos sideways with a "rotate me" flag that the OCR
 * service ignores, so it would read whole columns instead of rows. Also keeps the file under the size
 * limit and enlarges very small photos, whose letters are otherwise too small to read.
 */
export async function prepareForOcr(bytes: Buffer, mimeType: string): Promise<{ bytes: Buffer; mimeType: string }> {
  if (mimeType === "image/heic") return prepareForOcr(await heicToJpeg(bytes), "image/jpeg");
  try {
    const { width = 0, height = 0 } = await sharp(bytes).metadata();
    const longest = Math.max(width, height);
    for (const [size, quality] of [[2400, 85], [2000, 80], [1800, 65], [1500, 55]]) {
      const target = longest < 1600 ? Math.min(size, 2000) : Math.min(size, longest);
      const out = await sharp(bytes)
        .rotate()
        .flatten({ background: "#ffffff" })
        .resize({ width: target, height: target, fit: "inside" })
        .jpeg({ quality })
        .toBuffer();
      if (out.length <= MAX_OCR_BYTES) return { bytes: out, mimeType: "image/jpeg" };
    }
  } catch {
    // Not decodable here: let the OCR service try the original and report its own error.
  }
  return { bytes, mimeType };
}
