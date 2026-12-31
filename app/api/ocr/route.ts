import { NextRequest, NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api";
import { getOcrProvider } from "@/lib/ocr";
import { readUpload } from "@/lib/receipts/upload";

export const runtime = "nodejs";
export const maxDuration = 90;

/** Stateless OCR preview: returns text without saving anything. */
export const POST = withApiErrors(async (request: NextRequest) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }
  const upload = await readUpload(file);
  if ("error" in upload) return NextResponse.json({ error: upload.error }, { status: 400 });
  try {
    const fullText = await getOcrProvider().extractText({ ...upload, filename: file.name });
    const lines = fullText.split(/\r?\n/).map((t) => t.trim()).filter(Boolean).map((text) => ({ text }));
    return NextResponse.json({ fullText, lines });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "OCR failed" }, { status: 502 });
  }
}, { limit: "scan" });
