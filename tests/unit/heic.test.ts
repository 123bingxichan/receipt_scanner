import sharp from "sharp";
import { expect, it } from "vitest";
import { readUpload } from "@/lib/receipts/upload";
import libheif from "libheif-js/wasm-bundle";
import { SMALL_HEIC } from "../helpers/photo";

it("converts a real HEIC photo with the real decoder", async () => {
  const upload = await readUpload(new File([SMALL_HEIC], "IMG_1.HEIC"));
  if ("error" in upload) throw new Error(upload.error);
  expect(upload.mimeType).toBe("image/jpeg");
  expect(await sharp(upload.bytes).metadata()).toMatchObject({ format: "jpeg", width: 96, height: 64 });
  const { channels } = await sharp(upload.bytes).stats();
  for (const { mean } of channels.slice(0, 3)) expect(mean).toBeGreaterThan(210);
});

it("refuses a damaged HEIC photo", async () => {
  for (const bytes of [SMALL_HEIC.slice(0, 300), SMALL_HEIC.slice(0, 40), SMALL_HEIC.map((b, i) => (i > 100 ? b ^ 0x5a : b))]) {
    expect(await readUpload(new File([bytes], "IMG_1.HEIC"))).toEqual({ error: expect.stringMatching(/could not be read|too large/) });
  }
});

it("gives back the memory of files it can't read", async () => {
  // A HEIC beginning, then 9 MB in which there is no picture.
  const junk = new Uint8Array(9_000_000).fill(7);
  junk.set(SMALL_HEIC.slice(0, 32));
  const upload = () => readUpload(new File([junk], "IMG_1.HEIC"));
  expect(await upload()).toEqual({ error: expect.stringMatching(/could not be read/) });
  const before = libheif.HEAPU8.length;
  for (let i = 0; i < 15; i++) await upload();
  expect(libheif.HEAPU8.length).toBe(before);
  expect(await readUpload(new File([SMALL_HEIC], "IMG_2.HEIC"))).toMatchObject({ mimeType: "image/jpeg" });
});
