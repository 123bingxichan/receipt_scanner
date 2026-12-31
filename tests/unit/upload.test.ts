import libheif from "libheif-js/wasm-bundle";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { imageTypeOf, readUpload } from "@/lib/receipts/upload";
import { MAX_UPLOAD_BYTES } from "@/lib/receipts/validation";

vi.mock("libheif-js/wasm-bundle", () => ({ default: { HeifDecoder: vi.fn() } }));
afterEach(() => vi.mocked(libheif.HeifDecoder).mockReset());

/** What the decoder finds: a white photo of this size, or nothing. */
function heicOf(size?: { width: number; height: number }) {
  const display = vi.fn((pixels, done) => done({ ...pixels, data: pixels.data.fill(255) }));
  const [free, close] = [vi.fn(), vi.fn()];
  const images = size ? [{ get_width: () => size.width, get_height: () => size.height, display, free }] : [];
  vi.mocked(libheif.HeifDecoder).mockImplementation(() => ({ decoder: { delete: close }, decode: () => images }));
  return { display, free, close };
}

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
    const { close } = heicOf({ width: 2, height: 3 });
    const upload = await readUpload(file(heic, "IMG_0192.HEIC", type));
    if ("error" in upload) throw new Error(upload.error);
    expect(upload.mimeType).toBe("image/jpeg");
    expect(await sharp(upload.bytes).metadata()).toMatchObject({ format: "jpeg", width: 2, height: 3 });
    expect(close).toHaveBeenCalled();
  });

  it("goes by what the file is, whatever it is called", async () => {
    const upload = await readUpload(file(await jpeg(), "receipt.heic", "image/heic"));
    expect(upload).toMatchObject({ mimeType: "image/jpeg" });
    expect(libheif.HeifDecoder).not.toHaveBeenCalled();
  });

  it("drops the place and phone a photo was taken with, and turns it upright", async () => {
    const photo = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#fff" } })
      .withExif({ IFD0: { Make: "Apple", Model: "iPhone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 52/1 0/1" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const upload = await readUpload(file(photo, "r.jpg"));
    if ("error" in upload) throw new Error(upload.error);
    const kept = await sharp(upload.bytes).metadata();
    expect([kept.width, kept.height]).toEqual([20, 40]);
    expect(kept.exif).toBeUndefined();
    expect(upload.bytes.includes("iPhone")).toBe(false);
  });

  it("drops anything hidden after the photo", async () => {
    const upload = await readUpload(file(Buffer.concat([await jpeg(), Buffer.from("<script>alert(1)</script>")]), "r.jpg"));
    if ("error" in upload) throw new Error(upload.error);
    expect(upload.bytes.includes("<script>")).toBe(false);
  });

  it("refuses small files that claim to be enormous pictures, without opening them", async () => {
    // A PNG whose header says 30,000 x 30,000.
    const bomb = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#fff" } }).png().toBuffer();
    bomb.writeUInt32BE(30_000, 16);
    bomb.writeUInt32BE(30_000, 20);
    expect(await readUpload(file(bomb, "bomb.png"))).toEqual({ error: expect.any(String) });
    const { display, free, close } = heicOf({ width: 100_000, height: 100_000 });
    expect(await readUpload(file(heic, "bomb.heic"))).toEqual({ error: expect.stringMatching(/too large to open/) });
    expect(display).not.toHaveBeenCalled();
    expect(free).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it("explains what is wrong with a file it can't use", async () => {
    const { close } = heicOf();
    expect(await readUpload(file(heic, "broken.heic"))).toEqual({ error: expect.stringMatching(/HEIC photo could not be read/) });
    expect(close).toHaveBeenCalled();
    expect(await readUpload(file(Buffer.from("%PDF"), "r.jpg", "image/jpeg"))).toEqual({ error: expect.stringMatching(/Unsupported/) });
    expect(await readUpload(file(Buffer.alloc(0), "r.jpg", "image/jpeg"))).toEqual({ error: "File is empty." });
    const huge = Buffer.concat([await jpeg(), Buffer.alloc(MAX_UPLOAD_BYTES)]);
    expect(await readUpload(file(huge, "r.jpg"))).toEqual({ error: expect.stringMatching(/too large/) });
  });
});
