import decodeHeic from "heic-decode";
import sharp, { type Sharp } from "sharp";

/** OCR.space rejects files over 1 MB on the free plan. */
const MAX_OCR_BYTES = 1_000_000;

/**
 * Largest photo to open: a full 48-megapixel iPhone photo, and a little more. A small file can claim to be
 * enormous and use up the server's memory when opened, so this is checked before decoding.
 */
const MAX_PIXELS = 50_000_000;

const UNREADABLE_HEIC = "This HEIC photo could not be read. Save it as JPEG (or take a screenshot of it) and upload that.";
const TOO_MANY_PIXELS = "This photo is too large to open (over 50 megapixels). Take a screenshot of it and upload that.";

class TooManyPixelsError extends Error {
  constructor() {
    super(TOO_MANY_PIXELS);
  }
}

/** iPhones save photos as HEIC, which neither sharp, the OCR service nor most browsers can open. */
async function openHeic(bytes: Buffer): Promise<Sharp> {
  try {
    const images = await decodeHeic.all({ buffer: bytes });
    try {
      const { width, height } = images[0];
      if (!(width > 0 && height > 0)) throw new Error("No image");
      if (width * height > MAX_PIXELS) throw new TooManyPixelsError();
      const { data } = await images[0].decode();
      const pixels = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
      return sharp(pixels, { raw: { width, height, channels: 4 } });
    } finally {
      images.dispose();
    }
  } catch (error) {
    throw error instanceof TooManyPixelsError ? error : new Error(UNREADABLE_HEIC);
  }
}

export async function heicToJpeg(bytes: Buffer): Promise<Buffer> {
  return (await openHeic(bytes)).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();
}

/** Vercel can't send back a photo over 4.5 MB. */
const MAX_STORED_BYTES = 4_000_000;

/**
 * Redraw an uploaded photo as a plain JPEG before keeping it. That proves it really is a photo, turns it
 * upright, and drops everything else a file can carry, such as the place and phone it was taken with.
 */
export async function cleanPhoto(bytes: Buffer, mimeType: string): Promise<Buffer> {
  let photo: Sharp;
  if (mimeType === "image/heic") {
    photo = await openHeic(bytes);
  } else {
    photo = sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" });
    const { width = 0, height = 0 } = await photo.metadata().catch(() => ({ width: 0, height: 0 }));
    if (width * height > MAX_PIXELS) throw new TooManyPixelsError();
  }
  const upright = photo
    .rotate()
    .flatten({ background: "#ffffff" })
    .resize({ width: 3000, height: 3000, fit: "inside", withoutEnlargement: true });
  try {
    const good = await upright.clone().jpeg({ quality: 88 }).toBuffer();
    return good.length <= MAX_STORED_BYTES ? good : await upright.clone().jpeg({ quality: 70 }).toBuffer();
  } catch {
    throw new Error(mimeType === "image/heic" ? UNREADABLE_HEIC : "This photo could not be read. Try taking it again.");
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
    const { width = 0, height = 0 } = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata();
    const longest = Math.max(width, height);
    for (const [size, quality] of [[2400, 85], [2000, 80], [1800, 65], [1500, 55]]) {
      const target = longest < 1600 ? Math.min(size, 2000) : Math.min(size, longest);
      const out = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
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
