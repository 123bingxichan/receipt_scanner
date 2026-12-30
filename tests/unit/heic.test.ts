import sharp from "sharp";
import { expect, it } from "vitest";
import { readUpload } from "@/lib/receipts/upload";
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
