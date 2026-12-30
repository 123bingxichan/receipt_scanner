import { withApiErrors } from "@/lib/api";
import { exportUserData } from "@/lib/db/export";
import { getCurrentUserId } from "@/lib/db/user";

export const runtime = "nodejs";

/** Download everything the app holds about you, as one JSON file. Photos are downloaded one by one from Receipts. */
export const GET = withApiErrors(async () => {
  const pieces = exportUserData(await getCurrentUserId());
  const encoder = new TextEncoder();
  // Sent as it is read, because Vercel caps replies sent in one piece at 4.5 MB.
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await pieces.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    }
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="receipt-scan-${new Date().toISOString().slice(0, 10)}.json"`
    }
  });
});
