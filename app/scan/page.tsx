import { Suspense } from "react";
import { ScanPage } from "@/components/scan-page";
import { Loading } from "@/components/ui";

export default function Scan() {
  return (
    <Suspense fallback={<Loading />}>
      <ScanPage />
    </Suspense>
  );
}
