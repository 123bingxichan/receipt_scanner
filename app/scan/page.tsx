import { Suspense } from "react";
import { ScanPage } from "@/components/scan-page";
import { Loading } from "@/components/ui";
import { requirePageUser } from "@/lib/auth/session";

export default async function Scan() {
  await requirePageUser("/scan");
  return (
    <Suspense fallback={<Loading />}>
      <ScanPage />
    </Suspense>
  );
}
