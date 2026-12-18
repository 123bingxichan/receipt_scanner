import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getOcrProvider } from "@/lib/ocr";

// Saves OCR text for labelled receipt photos so the fixture tests run offline and deterministically.
// It sends images to the real OCR provider, so it only runs when asked:
//   RECORD_OCR=1 npm test -- tests/fixtures/record-ocr.test.ts       (RECORD_OCR_FORCE=1 re-records)
// Only photos in receipts/ that already have a <name>.expected.json are sent.
const run = process.env.RECORD_OCR === "1" ? describe : describe.skip;

const IMAGES = path.join(process.cwd(), "receipts");
const OUT = path.join(process.cwd(), "tests", "fixtures", "receipts");
const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic"
};

// Vitest runs with NODE_ENV=test, so Next-style loaders skip .env.local; read the OCR settings directly.
// Like Next.js, the first file to define a variable wins, and a real environment variable beats both.
function loadOcrEnv() {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^(OCR_PROVIDER|OCR_SPACE_API_KEY)\s*=\s*"?([^"]*)"?\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  }
}

run("record OCR text for labelled receipt photos", () => {
  it("writes <name>.ocr.txt beside each <name>.expected.json", async () => {
    loadOcrEnv();
    if (process.env.OCR_PROVIDER !== "ocr_space") {
      throw new Error("Refusing to record: set OCR_PROVIDER=ocr_space, or mock text would be saved for every image.");
    }
    const provider = getOcrProvider();
    const force = process.env.RECORD_OCR_FORCE === "1";

    const images = existsSync(IMAGES)
      ? readdirSync(IMAGES).filter((f) => MIME[path.extname(f).toLowerCase()])
      : [];
    const labelled = images.filter((f) => existsSync(path.join(OUT, `${path.parse(f).name}.expected.json`))).sort();
    if (!labelled.length) {
      console.log("No photo in receipts/ has a matching tests/fixtures/receipts/<name>.expected.json; nothing to record.");
      return;
    }

    const failures: string[] = [];
    for (const file of labelled) {
      const name = path.parse(file).name;
      const out = path.join(OUT, `${name}.ocr.txt`);
      if (existsSync(out) && !force) {
        console.log(`skip    ${name} (already recorded)`);
        continue;
      }
      try {
        const text = await provider.extractText({
          bytes: readFileSync(path.join(IMAGES, file)),
          mimeType: MIME[path.extname(file).toLowerCase()],
          filename: file
        });
        writeFileSync(out, `${text}\n`);
        console.log(`saved   ${name} (${text.split(/\r?\n/).length} lines)`);
      } catch (error) {
        failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
        console.log(`FAILED  ${name}`);
      }
    }
    expect(failures).toEqual([]);
  }, 10 * 60_000);
});
