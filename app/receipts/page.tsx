import { ReceiptsPage } from "@/components/receipts-page";
import { requirePageUser } from "@/lib/auth/session";

export default async function Receipts() {
  await requirePageUser("/receipts");
  return <ReceiptsPage />;
}
