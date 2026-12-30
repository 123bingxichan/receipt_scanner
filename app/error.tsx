"use client";

import { useEffect } from "react";
import { AlertIcon } from "@/components/icons";
import { Empty } from "@/components/ui";

/** Shown in place of a page that crashed. The installed app has no reload button of its own, so this has one. */
export default function PageError({ error }: { error: Error }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="page">
      <div className="card">
        <Empty icon={<AlertIcon size={22} />} title="Something went wrong">
          <p>This page stopped working. Your saved receipts are not affected.</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload the page
          </button>
        </Empty>
      </div>
    </div>
  );
}
