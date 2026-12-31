import Link from "next/link";
import { connection } from "next/server";
import { PageHead } from "@/components/ui";

export default async function NotFound() {
  // Rendered per request: a page built ahead of time can't carry the script policy's one-time code.
  await connection();
  return (
    <div className="page">
      <PageHead title="Page not found" sub="It may have been deleted, or the address has a typo." />
      <div>
        <Link href="/" className="btn btn-primary">
          Go to the dashboard
        </Link>
      </div>
    </div>
  );
}
