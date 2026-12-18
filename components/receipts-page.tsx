"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronIcon, DownloadIcon, ReceiptIcon } from "@/components/icons";
import { Card, CategoryTag, Empty, Loading, PageHead } from "@/components/ui";
import { useApi } from "@/lib/client/fetch";
import { formatDate, formatDateLong, formatTimestamp, formatUsd, pluralize } from "@/lib/format";
import { receiptToCsv } from "@/lib/receipt-utils";
import type { ReceiptRecord } from "@/lib/types";

export function ReceiptsPage() {
  const approved = useApi<{ receipts: ReceiptRecord[] }>("/api/receipts?status=APPROVED");
  const pending = useApi<{ receipts: ReceiptRecord[] }>("/api/receipts?status=NEEDS_REVIEW");
  const [open, setOpen] = useState<string | null>(null);

  // Open the receipt linked from the dashboard (/receipts#id).
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) setOpen(id);
  }, []);

  const receipts = useMemo(
    () => [...(approved.data?.receipts ?? [])].sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt)),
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
    await fetch(`/api/receipts/${r.id}`, { method: "DELETE" });
    await approved.reload();
  }

  if (approved.loading && !approved.data) return <Loading />;
  const drafts = pending.data?.receipts ?? [];

  return (
    <div className="page">
      <PageHead
        title="Receipts"
        sub={`${pluralize(receipts.length, "saved receipt")}`}
        actions={
          <button type="button" className="btn" onClick={exportCsv} disabled={!receipts.length}>
            <DownloadIcon size={18} /> Export CSV
          </button>
        }
      />
      {approved.error ? <div className="alert alert-error">{approved.error}</div> : null}

      {drafts.length ? (
        <Card title="Waiting for review" sub="Scanned but not saved yet.">
          <div className="list">
            {drafts.map((r) => (
              <Link key={r.id} href={`/scan?id=${r.id}`} className="list-row">
                <span className="icon-tile">
                  <ReceiptIcon size={18} />
                </span>
                <div className="list-main">
                  <div className="list-title">Scanned {formatTimestamp(r.createdAt)}</div>
                  <div className="list-sub">
                    {pluralize(r.items.length, "item")} · {formatUsd(r.totalCents)}
                  </div>
                </div>
                <span className="badge badge-warn">Review</span>
                <ChevronIcon size={18} />
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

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
          <Card key={m.key} title={m.label} actions={<span className="muted num">{formatUsd(m.total)}</span>}>
            <div className="list">
              {m.receipts.map((r) => {
                const isOpen = open === r.id;
                const categories = [...new Set(r.items.map((i) => i.category))].slice(0, 3);
                return (
                  <div key={r.id} id={r.id}>
                    <button type="button" className="list-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
                      <span className="icon-tile">
                        <ReceiptIcon size={18} />
                      </span>
                      <div className="list-main">
                        <div className="list-title">{formatDate(r.purchasedAt, { weekday: "long", month: "short", day: "numeric" })}</div>
                        <div className="list-sub">{pluralize(r.items.length, "item")}</div>
                      </div>
                      <div className="row" style={{ gap: 14 }}>
                        <span className="row small" style={{ gap: 12 }}>
                          {categories.map((c) => (
                            <CategoryTag key={c} category={c} />
                          ))}
                        </span>
                        <span className="list-end">{formatUsd(r.totalCents)}</span>
                      </div>
                    </button>
                    {isOpen ? (
                      <div style={{ padding: "2px 4px 16px 56px" }} className="stack">
                        <div className="table-wrap">
                          <table className="table">
                            <thead>
                              <tr>
                                <th>Item</th>
                                <th>Amount</th>
                                <th>Category</th>
                                <th className="num">Price</th>
                              </tr>
                            </thead>
                            <tbody>
                              {r.items.map((item) => (
                                <tr key={item.id}>
                                  <td>
                                    <div style={{ fontWeight: 600 }}>{item.productName || item.name}</div>
                                    {item.productName ? (
                                      <div className="faint" style={{ fontSize: 12, fontFamily: "ui-monospace, monospace" }}>
                                        {item.name}
                                      </div>
                                    ) : null}
                                  </td>
                                  <td className="muted">{item.quantityText || "—"}</td>
                                  <td>
                                    <CategoryTag category={item.category} />
                                  </td>
                                  <td className="num">{formatUsd(item.lineTotalCents)}</td>
                                </tr>
                              ))}
                              {r.taxCents ? (
                                <tr>
                                  <td className="muted" colSpan={3}>
                                    Tax
                                  </td>
                                  <td className="num">{formatUsd(r.taxCents)}</td>
                                </tr>
                              ) : null}
                            </tbody>
                          </table>
                        </div>
                        <div className="row" style={{ flexWrap: "wrap" }}>
                          <a className="btn btn-sm" href={`/api/receipts/${r.id}/image`} target="_blank" rel="noreferrer">
                            View photo
                          </a>
                          <button type="button" className="btn btn-sm btn-ghost btn-danger" onClick={() => remove(r)}>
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
