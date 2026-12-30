"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CategoryIcon, ChevronIcon, DownloadIcon, ReceiptIcon } from "@/components/icons";
import { Card, DayTile, Empty, LoadFailed, Loading, PageHead } from "@/components/ui";
import { PhotoDialog } from "@/components/photo-dialog";
import { sendJson, useApi } from "@/lib/client/fetch";
import {
  categoryLabel,
  describeAmount,
  formatDate,
  formatDateLong,
  formatTimestamp,
  formatUsd,
  itemNames,
  pluralize,
  topCategories,
  withPurchaseTime
} from "@/lib/format";
import { receiptToCsv } from "@/lib/receipt-utils";
import type { ReceiptRecord } from "@/lib/types";

/** Scans that were never saved, each opening its review. Shows nothing when there are none. */
export function WaitingForReview() {
  const { data } = useApi<{ receipts: ReceiptRecord[] }>("/api/receipts?status=NEEDS_REVIEW");
  if (!data?.receipts.length) return null;
  return (
    <Card title="Waiting for review">
      <div className="list">
        {data.receipts.map((r) => (
          <Link key={r.id} href={`/scan?id=${r.id}`} className="list-row">
            <div className="list-main">
              <div className="list-title">
                {pluralize(r.items.length, "item")}, {formatUsd(r.totalCents)}
              </div>
              <div className="list-sub">Scanned {formatTimestamp(r.createdAt)}</div>
            </div>
            <span className="badge badge-tag">Review</span>
            <ChevronIcon size={18} className="list-chevron" />
          </Link>
        ))}
      </div>
    </Card>
  );
}

/** Everything on one saved receipt. */
function ReceiptItems({ receipt }: { receipt: ReceiptRecord }) {
  return (
    <ul className="lines">
      {receipt.items.map((item) => {
        const { title, detail } = itemNames(item);
        return (
          <li key={item.id}>
            <CategoryIcon category={item.category} />
            <span className="sr-only">{categoryLabel(item.category)}: </span>
            <div className="list-main">
              <div className="lines-name">{title}</div>
              <div className="lines-detail">{[describeAmount(item.quantityText), detail].filter(Boolean).join(" · ")}</div>
            </div>
            <span className="lines-cost">{formatUsd(item.lineTotalCents)}</span>
          </li>
        );
      })}
      {receipt.taxCents ? (
        <li>
          <span className="list-main muted">Tax</span>
          <span className="lines-cost">{formatUsd(receipt.taxCents)}</span>
        </li>
      ) : null}
    </ul>
  );
}

export function ReceiptsPage() {
  const approved = useApi<{ receipts: ReceiptRecord[] }>("/api/receipts?status=APPROVED");
  const [open, setOpen] = useState<string | null>(null);
  const [photoOf, setPhotoOf] = useState<string | null>(null);
  const [error, setError] = useState("");

  // Open the receipt linked from the dashboard (/receipts#id).
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) setOpen(id);
  }, []);

  const receipts = useMemo(
    () => (approved.data?.receipts ?? []).map((r) => withPurchaseTime(r)).sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt)),
    [approved.data]
  );
  const months = useMemo(() => {
    const groups: Array<{ key: string; label: string; total: number; receipts: ReceiptRecord[] }> = [];
    for (const r of receipts) {
      const key = r.purchasedAt.slice(0, 7);
      let group = groups.find((g) => g.key === key);
      if (!group) {
        group = { key, label: formatDate(r.purchasedAt, { month: "long", year: "numeric" }), total: 0, receipts: [] };
        groups.push(group);
      }
      group.receipts.push(r);
      group.total += r.totalCents;
    }
    return groups;
  }, [receipts]);

  function exportCsv() {
    const blob = new Blob([receiptToCsv(receipts)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `receipts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function remove(r: ReceiptRecord) {
    if (!window.confirm(`Delete the ${formatDateLong(r.purchasedAt)} receipt (${formatUsd(r.totalCents)})? This can't be undone.`)) return;
    setError("");
    try {
      await sendJson(`/api/receipts/${r.id}`, "DELETE");
      await approved.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the receipt");
    }
  }

  if (approved.loading && !approved.data) return <Loading />;
  if (approved.error && !approved.data) return <LoadFailed title="Receipts" what="receipts" error={approved.error} onRetry={approved.reload} />;

  return (
    <div className="page">
      <PageHead
        title="Receipts"
        sub={`${receipts.length} saved`}
        actions={
          <button type="button" className="btn" onClick={exportCsv} disabled={!receipts.length}>
            <DownloadIcon size={18} /> Export CSV
          </button>
        }
      />
      {approved.error || error ? <div className="alert alert-error">{approved.error || error}</div> : null}
      <PhotoDialog receiptId={photoOf} open={photoOf !== null} onClose={() => setPhotoOf(null)} />

      <WaitingForReview />

      {receipts.length === 0 ? (
        <Card>
          <Empty icon={<ReceiptIcon />} title="No saved receipts">
            <Link href="/scan" className="btn btn-primary">
              Scan a receipt
            </Link>
          </Empty>
        </Card>
      ) : (
        months.map((m) => (
          <Card key={m.key} title={m.label} actions={<span className="list-end">{formatUsd(m.total)}</span>}>
            <div className="list">
              {m.receipts.map((r) => {
                const isOpen = open === r.id;
                return (
                  <div key={r.id} id={r.id}>
                    <button type="button" className="list-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
                      <DayTile iso={r.purchasedAt} />
                      <div className="list-main">
                        <div className="list-title">{pluralize(r.items.length, "item")}</div>
                        <div className="list-sub">{topCategories(r)}</div>
                      </div>
                      <span className="list-end">{formatUsd(r.totalCents)}</span>
                      <ChevronIcon size={18} className="list-chevron" />
                    </button>
                    {isOpen ? (
                      <div className="stack receipt-open">
                        <ReceiptItems receipt={r} />
                        <div className="row" style={{ flexWrap: "wrap" }}>
                          <button type="button" className="btn" onClick={() => setPhotoOf(r.id)}>
                            View photo
                          </button>
                          <button type="button" className="btn btn-ghost btn-danger" onClick={() => remove(r)}>
                            Delete receipt
                          </button>
                        </div>
                        <details className="raw">
                          <summary>Text read from the photo</summary>
                          <pre>{r.rawOcrText}</pre>
                        </details>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
