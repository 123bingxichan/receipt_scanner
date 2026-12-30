import decodeHeic from "heic-decode";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { imageTypeOf, readUpload } from "@/lib/receipts/upload";
import { MAX_UPLOAD_BYTES } from "@/lib/receipts/validation";

vi.mock("heic-decode", () => ({ default: vi.fn() }));
afterEach(() => vi.mocked(decodeHeic).mockReset());

const jpeg = () => sharp({ create: { width: 4, height: 4, channels: 3, background: "#fff" } }).jpeg().toBuffer();
const heic = Buffer.from("\0\0\0\x2cftypheic\0\0\0\0mif1MiHB", "latin1");
const file = (bytes: Buffer, name: string, type = "") => new File([new Uint8Array(bytes)], name, { type });

describe("imageTypeOf", () => {
  it("knows each kind of photo by its contents", async () => {
    const photo = sharp({ create: { width: 4, height: 4, channels: 3, background: "#fff" } });
    expect(imageTypeOf(await photo.clone().jpeg().toBuffer())).toBe("image/jpeg");
    expect(imageTypeOf(await photo.clone().png().toBuffer())).toBe("image/png");
    expect(imageTypeOf(await photo.clone().webp().toBuffer())).toBe("image/webp");
    expect(imageTypeOf(heic)).toBe("image/heic");
    expect(imageTypeOf(Buffer.from("%PDF-1.7 not a photo"))).toBeNull();
    expect(imageTypeOf(Buffer.alloc(0))).toBeNull();
  });
});

describe("readUpload", () => {
  it.each(["", "application/octet-stream", "image/heif"])("turns an iPhone photo labelled %j into a JPEG", async (type) => {
    vi.mocked(decodeHeic).mockResolvedValue({ width: 2, height: 3, data: new Uint8ClampedArray(2 * 3 * 4).fill(255) });
    const upload = await readUpload(file(heic, "IMG_0192.HEIC", type));
    if ("error" in upload) throw new Error(upload.error);
    expect(upload.mimeType).toBe("image/jpeg");
    expect(await sharp(upload.bytes).metadata()).toMatchObject({ format: "jpeg", width: 2, height: 3 });
  });

  it("keeps other photos as they are, whatever they are called", async () => {
    const bytes = await jpeg();
    expect(await readUpload(file(bytes, "receipt.heic", "image/heic"))).toEqual({ bytes, mimeType: "image/jpeg" });
    expect(decodeHeic).not.toHaveBeenCalled();
  });

  it("explains what is wrong with a file it can't use", async () => {
    vi.mocked(decodeHeic).mockRejectedValue(new Error("HEIF image not found"));
    expect(await readUpload(file(heic, "broken.heic"))).toEqual({ error: expect.stringMatching(/HEIC photo could not be read/) });
    expect(await readUpload(file(Buffer.from("%PDF"), "r.jpg", "image/jpeg"))).toEqual({ error: expect.stringMatching(/Unsupported/) });
    expect(await readUpload(file(Buffer.alloc(0), "r.jpg", "image/jpeg"))).toEqual({ error: "File is empty." });
    const huge = Buffer.concat([await jpeg(), Buffer.alloc(MAX_UPLOAD_BYTES)]);
    expect(await readUpload(file(huge, "r.jpg"))).toEqual({ error: expect.stringMatching(/too large/) });
  });
});
