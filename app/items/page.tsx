import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/auth/session";

/** Items became the Pantry. */
export default async function Items() {
  await requirePageUser("/pantry");
  redirect("/pantry");
}
