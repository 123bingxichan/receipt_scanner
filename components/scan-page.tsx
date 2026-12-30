"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { AlertIcon, CameraIcon, CloseIcon, PlusIcon, UploadIcon } from "@/components/icons";
import { Card, PageHead } from "@/components/ui";
import { apiFetch, readJson, sendJson } from "@/lib/client/fetch";
import { shrinkPhoto } from "@/lib/client/photo";
import { CATEGORIES, categoryColor, formatDateLong, formatUsd, pluralize } from "@/lib/format";
import type { ItemCategory, ReceiptItem, ReceiptRecord } from "@/lib/types";

/** What will be saved: the items plus the tax read from the receipt. */
function draftTotal(receipt: ReceiptRecord): number {
  return receipt.items.reduce((sum, item) => sum + item.lineTotalCents, receipt.taxCents ?? 0);
}

type Phase = { kind: "idle" } | { kind: "scanning"; file: string } | { kind: "review" } | { kind: "saved"; receipt: ReceiptRecord };

export function ScanPage() {
  const router = useRouter();
  const params = useSearchParams();
  const reviewId = params?.get("id") ?? null;
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [draft, setDraft] = useState<ReceiptRecord | null>(null);
  const [printedTotal, setPrintedTotal] = useState(0);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const startReview = useCallback((receipt: ReceiptRecord) => {
    setDraft(receipt);
    setPrintedTotal(receipt.totalCents);
    setPhase({ kind: "review" });
  }, []);

  // Open a scan that was left unreviewed (from the Receipts screen).
  useEffect(() => {
    if (!reviewId) return;
    fetch(`/api/receipts/${reviewId}`)
      .then(async (res) => {
        const data = await readJson<{ receipt?: ReceiptRecord }>(res);
        if (!res.ok || !data.receipt) throw new Error(data.error ?? "Could not open that receipt");
        startReview(data.receipt);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not open that receipt"));
  }, [reviewId, startReview]);

  async function scan(file: File) {
    setError("");
    setPhase({ kind: "scanning", file: file.name });
    try {
      const body = new FormData();
      body.append("file", await shrinkPhoto(file));
      const res = await apiFetch("/api/receipts", { method: "POST", body });
      const data = await readJson<{ receipt?: ReceiptRecord }>(res);
      if (!res.ok || !data.receipt) throw new Error(data.error ?? `Upload failed (${res.status})`);
      startReview(data.receipt);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
      setPhase({ kind: "idle" });
    }
  }

  function onPick(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (file) void scan(file);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void scan(file);
  }

  function updateItem(index: number, patch: Partial<ReceiptItem>) {
    setDraft((d) => (d ? { ...d, items: d.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) } : d));
  }

  function removeItem(index: number) {
    setDraft((d) => (d ? { ...d, items: d.items.filter((_, i) => i !== index) } : d));
  }

  function addItem() {
    setDraft((d) =>
      d
        ? {
            ...d,
            items: [
              ...d.items,
              { id: `new-${Date.now()}`, name: "", quantityText: "", lineTotalCents: 0, category: "other", necessity: "unknown" }
            ]
          }
        : d
    );
  }

  async function save() {
    if (!draft) return;
    const items = draft.items
      .map((i) => ({ ...i, name: i.name.trim() || i.productName?.trim() || "" }))
      .filter((i) => i.name);
    setSaving(true);
    setError("");
    try {
      await sendJson(`/api/receipts/${draft.id}`, "PATCH", {
        merchant: draft.merchant,
        purchasedAt: draft.purchasedAt,
        items: items.map(({ name, productName, shortName, quantityText, quantityGrams, lineTotalCents, category, necessity }) => ({
          name,
          productName: productName?.trim() || undefined,
          shortName: shortName?.trim() || undefined,
          quantityText,
          quantityGrams,
          lineTotalCents,
          category,
          necessity
        }))
      });
      const { receipt } = await sendJson<{ receipt: ReceiptRecord }>(`/api/receipts/${draft.id}/approve`, "POST");
      setDraft(null);
      setPhase({ kind: "saved", receipt });
      if (reviewId) router.replace("/scan");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the receipt");
    } finally {
      setSaving(false);
    }
  }

  async function discard() {
    if (!draft || !window.confirm("Discard this scan? The photo and its items are deleted.")) return;
    try {
      await fetch(`/api/receipts/${draft.id}`, { method: "DELETE" });
    } finally {
      setDraft(null);
      setPhase({ kind: "idle" });
      if (reviewId) router.replace("/scan");
    }
  }

  const total = draft ? draftTotal(draft) : 0;

  return (
    <div className="page">
      <PageHead
        title="Scan a receipt"
        sub={phase.kind === "review" ? "Check what was read, fix anything off, then save." : "Upload a photo or take one with your phone."}
      />

      {error ? (
        <div className="alert alert-error" role="alert">
          <AlertIcon size={18} /> {error}
        </div>
      ) : null}

      <input ref={uploadRef} type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => onPick(e.target)} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPick(e.target)} />

      {phase.kind === "idle" || phase.kind === "scanning" ? (
        <Card>
          <div
            className="dropzone"
            data-over={over}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
          >
            {phase.kind === "scanning" ? (
              <>
                <div className="spinner" />
                <div>
                  <div style={{ fontWeight: 650 }}>Reading {phase.file}…</div>
                  <div className="muted small" style={{ marginTop: 4 }}>
                    Finding items, prices and what each one is. This takes a few seconds.
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="dropzone-icon">
                  <UploadIcon size={28} />
                </div>
                <div>
                  <div style={{ fontWeight: 650, fontSize: 17 }}>Drop a receipt photo here</div>
                  <div className="muted small" style={{ marginTop: 4 }}>
                    JPEG, PNG or HEIC. Flat, in focus and well lit reads best.
                  </div>
                </div>
                <div className="row" style={{ flexWrap: "wrap", justifyContent: "center" }}>
                  <button type="button" className="btn btn-primary" onClick={() => uploadRef.current?.click()}>
                    <UploadIcon size={18} /> Choose photo
                  </button>
                  <button type="button" className="btn" onClick={() => cameraRef.current?.click()}>
                    <CameraIcon size={18} /> Take photo
                  </button>
                </div>
              </>
            )}
          </div>
        </Card>
      ) : null}

      {phase.kind === "saved" ? (
        <Card>
          <div className="empty">
            <div className="icon-tile" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              ✓
            </div>
            <h3>Saved {formatUsd(phase.receipt.totalCents)}</h3>
            <p>
              {pluralize(phase.receipt.items.length, "item")} from {formatDateLong(phase.receipt.purchasedAt)} are in your
              items and dashboard.
            </p>
            <div className="row">
              <button type="button" className="btn btn-primary" onClick={() => setPhase({ kind: "idle" })}>
                Scan another
              </button>
              <Link href="/receipts" className="btn">
                See receipts
              </Link>
            </div>
          </div>
        </Card>
      ) : null}

      {phase.kind === "review" && draft ? (
        <>
          <Card
            title={pluralize(draft.items.length, "item")}
            sub="“What it is” and “Amount” are looked up and guessed; amounts with ~ are rough guesses."
            actions={
              <label className="field" style={{ minWidth: 220 }}>
                Purchased
                <input
                  className="input"
                  type="datetime-local"
                  value={draft.purchasedAt.slice(0, 16)}
                  onChange={(e) =>
                    e.target.value && setDraft({ ...draft, purchasedAt: new Date(`${e.target.value}Z`).toISOString() })
                  }
                />
              </label>
            }
          >
            <div className="review-row review-head" aria-hidden="true">
              <span>What it is</span>
              <span>Amount</span>
              <span style={{ textAlign: "right" }}>Price</span>
              <span>Category</span>
              <span />
            </div>
            {draft.items.map((item, i) => (
              <div className="review-row" key={item.id}>
                <div>
                  <input
                    className="input"
                    aria-label="What it is"
                    placeholder={item.name || "Item name"}
                    value={item.productName ?? ""}
                    onChange={(e) => updateItem(i, { productName: e.target.value })}
                  />
                  <input
                    className="review-receipt-text"
                    aria-label="Text on the receipt"
                    style={{ border: 0, background: "transparent", width: "100%", padding: "0 2px" }}
                    placeholder="Text on the receipt"
                    value={item.name}
                    onChange={(e) => updateItem(i, { name: e.target.value })}
                  />
                </div>
                <input
                  className="input"
                  aria-label="Amount"
                  placeholder="—"
                  value={item.quantityText}
                  onChange={(e) => updateItem(i, { quantityText: e.target.value })}
                />
                <div className="price-input">
                  <span>$</span>
                  <input
                    className="input"
                    aria-label="Price"
                    type="number"
                    step="0.01"
                    min="0"
                    value={(item.lineTotalCents / 100).toFixed(2)}
                    onChange={(e) => updateItem(i, { lineTotalCents: Math.round(Number(e.target.value || 0) * 100) })}
                  />
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <span className="dot" style={{ background: categoryColor(item.category) }} />
                  <select
                    className="select"
                    aria-label="Category"
                    value={item.category}
                    onChange={(e) => updateItem(i, { category: e.target.value as ItemCategory })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" aria-label="Remove item" onClick={() => removeItem(i)}>
                  <CloseIcon size={16} />
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-ghost" style={{ marginTop: 8 }} onClick={addItem}>
              <PlusIcon size={16} /> Add item
            </button>
          </Card>

          {total !== printedTotal ? (
            <div className="alert" role="alert">
              <AlertIcon size={18} />
              <span>
                The receipt says <strong>{formatUsd(printedTotal)}</strong>, but these items add up to{" "}
                <strong>{formatUsd(total)}</strong>. An item or price was probably misread; compare with the photo.
              </span>
            </div>
          ) : null}

          <details className="raw card">
            <summary>Text read from the photo</summary>
            <pre>{draft.rawOcrText}</pre>
          </details>

          <div className="sticky-bar">
            <div>
              <div style={{ fontWeight: 750, fontSize: 20 }}>{formatUsd(total)}</div>
              <div className="muted small">{draft.taxCents ? `Includes ${formatUsd(draft.taxCents)} tax` : "Total"}</div>
            </div>
            <div className="row">
              <button type="button" className="btn btn-ghost btn-danger" onClick={discard}>
                Discard
              </button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
                {saving ? "Saving…" : "Save receipt"}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
