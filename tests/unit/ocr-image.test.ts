import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { prepareForOcr } from "@/lib/ocr/image";

describe("prepareForOcr", () => {
  it("turns a sideways phone photo upright", async () => {
    const photo = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: "#fff" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const out = await sharp((await prepareForOcr(photo, "image/jpeg")).bytes).metadata();
    expect([out.width, out.height]).toEqual([1500, 2000]);
    expect(out.orientation ?? 1).toBe(1);
  });

  it("brings a large photo under the OCR size limit", async () => {
    const raw = { width: 3000, height: 2000, channels: 3 as const };
    const photo = await sharp(randomBytes(3000 * 2000 * 3), { raw }).blur(1).jpeg({ quality: 95 }).toBuffer();
    expect(photo.length).toBeGreaterThan(1_000_000);
    expect((await prepareForOcr(photo, "image/jpeg")).bytes.length).toBeLessThanOrEqual(1_000_000);
  });

  it("passes undecodable files through, but explains an unreadable HEIC", async () => {
    const bytes = Buffer.from("not an image");
    expect(await prepareForOcr(bytes, "image/png")).toEqual({ bytes, mimeType: "image/png" });
    await expect(prepareForOcr(bytes, "image/heic")).rejects.toThrow(/HEIC/);
  });
});
