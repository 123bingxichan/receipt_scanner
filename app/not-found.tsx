import Link from "next/link";
import { connection } from "next/server";
import { ReceiptIcon } from "@/components/icons";
import { Empty } from "@/components/ui";

export default async function NotFound() {
  // Rendered per request: a page built ahead of time can't carry the script policy's one-time code.
  await connection();
  return (
    <div className="page">
      <div className="card">
        <Empty icon={<ReceiptIcon size={22} />} title="This page doesn't exist">
          <p>It may have been deleted, or the address has a typo.</p>
          <Link href="/" className="btn btn-primary">
            Go to the dashboard
          </Link>
        </Empty>
      </div>
    </div>
  );
}
