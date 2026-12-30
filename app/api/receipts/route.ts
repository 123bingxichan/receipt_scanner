import { NextRequest, NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { createReceipt, listReceipts } from "@/lib/db/receipts";
import { getCurrentUserId } from "@/lib/db/user";
import { enrichReceipt } from "@/lib/items/enrich";
import { applyLearnedCategories } from "@/lib/learning";
import { getOcrProvider } from "@/lib/ocr";
import { extractReceipt } from "@/lib/receipts/extract";
import { toReceiptRecord } from "@/lib/receipts/mapper";
import { readUpload } from "@/lib/receipts/upload";
import { getStorage } from "@/lib/storage";
import { storable } from "@/lib/storable";

export const runtime = "nodejs";
/** Reading a photo waits up to a minute for OCR, then for the item lookup. */
export const maxDuration = 180;

export const GET = withApiErrors(async (request: NextRequest) => {
  const userId = await getCurrentUserId();
  const status = request.nextUrl.searchParams.get("status");
  const rows = await listReceipts(
    userId,
    status === "APPROVED" || status === "NEEDS_REVIEW" ? status : undefined
  );
  return NextResponse.json({ receipts: rows.map(toReceiptRecord) });
});

/** Upload a receipt image: store it, run OCR, save a NEEDS_REVIEW receipt. */
export const POST = withApiErrors(async (request: NextRequest) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }
  const upload = await readUpload(file);
  if ("error" in upload) return NextResponse.json({ error: upload.error }, { status: 400 });
  const { bytes, mimeType } = upload;

  const userId = await getCurrentUserId();
  const storage = getStorage();

  let rawText: string;
  try {
    rawText = storable(await getOcrProvider().extractText({ bytes, mimeType, filename: file.name }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "OCR failed" },
      { status: 502 }
    );
  }

  const extracted = await applyLearnedCategories(userId, await enrichReceipt(extractReceipt(rawText)));
  const imageKey = await storage.save({ userId, bytes, mimeType });
  try {
    const row = await createReceipt(userId, {
      imageKey,
      originalName: storable(file.name).slice(0, 200),
      mimeType,
      sizeBytes: bytes.length,
      rawText,
      extracted
    });
    const receipt = { ...toReceiptRecord(row), lookupUnavailable: extracted.lookupUnavailable };
    return NextResponse.json({ receipt }, { status: 201 });
  } catch (error) {
    await storage.remove(imageKey);
    throw error;
  }
}, { limit: "scan" });
