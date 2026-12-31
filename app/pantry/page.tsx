import { PantryPage } from "@/components/pantry-page";
import { requirePageUser } from "@/lib/auth/session";

export default async function Pantry() {
  await requirePageUser("/pantry");
  return <PantryPage />;
}
