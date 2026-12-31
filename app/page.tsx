import { Dashboard } from "@/components/dashboard";
import { requirePageUser } from "@/lib/auth/session";

export default async function HomePage() {
  await requirePageUser("/");
  return <Dashboard />;
}
