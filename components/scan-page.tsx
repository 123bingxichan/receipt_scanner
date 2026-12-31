"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { AlertIcon, CameraIcon, CheckIcon, UploadIcon } from "@/components/icons";
import { WaitingForReview } from "@/components/receipts-page";
import { ReviewReceipt } from "@/components/review-receipt";
import { Card, Loading, PageHead } from "@/components/ui";
import { apiFetch, readJson } from "@/lib/client/fetch";
import { shrinkPhoto } from "@/lib/client/photo";
import { formatDateLong, formatUsd, pluralize } from "@/lib/format";
import type { ReceiptRecord } from "@/lib/types";

type Phase =
  | { kind: "idle" }
  | { kind: "opening" }
  | { kind: "scanning"; file: string }
  | { kind: "review"; receipt: ReceiptRecord }
  | { kind: "saved"; receipt: ReceiptRecord };

export function ScanPage() {
  const router = useRouter();
  const reviewId = useSearchParams()?.get("id") ?? null;
  const [phase, setPhase] = useState<Phase>({ kind: reviewId ? "opening" : "idle" });
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  // Open a scan that was left unreviewed (from the Receipts screen).
  useEffect(() => {
    if (!reviewId) return;
    apiFetch(`/api/receipts/${reviewId}`)
      .then(async (res) => {
        const data = await readJson<{ receipt?: ReceiptRecord }>(res);
        if (!res.ok || !data.receipt) throw new Error(data.error ?? "Could not open that receipt");
        setPhase({ kind: "review", receipt: data.receipt });
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Could not open that receipt");
        setPhase({ kind: "idle" });
      });
  }, [reviewId]);

  async function scan(file: File) {
    setError("");
    setPhase({ kind: "scanning", file: file.name });
    try {
      const body = new FormData();
      body.append("file", await shrinkPhoto(file));
      const res = await apiFetch("/api/receipts", { method: "POST", body });
      const data = await readJson<{ receipt?: ReceiptRecord }>(res);
      if (!res.ok || !data.receipt) throw new Error(data.error ?? `Upload failed (${res.status})`);
      setPhase({ kind: "review", receipt: data.receipt });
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

  /** Leave the review; its address would otherwise reopen a receipt that's done with. */
  function finish(next: Phase) {
    setPhase(next);
    window.scrollTo(0, 0);
    if (reviewId) router.replace("/scan");
  }

  if (phase.kind === "opening") return <Loading />;
  if (phase.kind === "review") {
    return (
      <ReviewReceipt
        key={phase.receipt.id}
        receipt={phase.receipt}
        onSaved={(receipt) => finish({ kind: "saved", receipt })}
        onDiscarded={() => finish({ kind: "idle" })}
      />
    );
  }

  return (
    <div className="page">
      <PageHead title="Scan a receipt" />

      {error ? (
        <div className="alert alert-error" role="alert">
          <AlertIcon size={18} /> {error}
        </div>
      ) : null}

      <input ref={uploadRef} type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => onPick(e.target)} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPick(e.target)} />

      {phase.kind === "scanning" ? (
        <Card>
          <div className="scanning" role="status">
            <div className="scan-paper" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            <div>
              <h2 className="card-title">Reading your receipt…</h2>
              <p className="card-sub">Finding each item, its price and what it is. This takes a few seconds.</p>
            </div>
          </div>
        </Card>
      ) : null}

      {phase.kind === "idle" ? (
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
          <button type="button" className="scan-action scan-action-camera" onClick={() => cameraRef.current?.click()}>
            <CameraIcon size={30} />
            <span>
              Take a photo
              <small>Lay it flat, fill the frame, avoid shadows.</small>
            </span>
          </button>
          <button type="button" className="scan-action" onClick={() => uploadRef.current?.click()}>
            <UploadIcon size={24} />
            <span>
              Choose a photo<span className="drop-note">, or drop it here</span>
              <small>JPEG, PNG, WebP or HEIC, up to 10 MB.</small>
            </span>
          </button>
          <WaitingForReview />
        </div>
      ) : null}

      {phase.kind === "saved" ? (
        <Card>
          <div className="empty">
            <div className="icon-tile icon-tile-tag">
              <CheckIcon size={22} strokeWidth={2.6} />
            </div>
            <h2>Saved {formatUsd(phase.receipt.totalCents)}</h2>
            <p>
              {pluralize(phase.receipt.items.length, "item")} from {formatDateLong(phase.receipt.purchasedAt)}, now in your
              spending and pantry.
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
    </div>
  );
}
