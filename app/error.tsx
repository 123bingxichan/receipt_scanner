"use client";

import { useEffect } from "react";
import { PageHead } from "@/components/ui";

/** Shown in place of a page that crashed. The installed app has no reload button of its own, so this has one. */
export default function PageError({ error }: { error: Error }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="page">
      <PageHead title="Something went wrong" sub="This page stopped working. Your saved receipts are not affected." />
      <div>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    </div>
  );
}
