"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AlertIcon, BackIcon, CheckIcon, CloseIcon, PlusIcon } from "@/components/icons";
import { ReviewItem } from "@/components/review-item";
import { SwipeToDelete } from "@/components/swipe-to-delete";
import { sendJson } from "@/lib/client/fetch";
import { formatUsd, isEstimate, itemNames, pluralize, withPurchaseTime } from "@/lib/format";
import type { ReceiptItem, ReceiptRecord } from "@/lib/types";

const NEW = "new-";
const UNDO_MS = 7000;
const HINT_KEY = "swipe-hint-seen";
const draftKey = (id: string) => `review-draft:${id}`;

type Edits = Pick<ReceiptRecord, "items" | "purchasedAt">;
type Removed = { item: ReceiptItem; index: number };

/** localStorage, for a browser that blocks it. */
function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Private mode or full storage: the page still works, it just won't remember.
  }
}

/** Edits left unsaved the last time this receipt was open on this device. */
function savedEdits(receipt: ReceiptRecord): Edits {
  try {
    const edits = JSON.parse(stored(draftKey(receipt.id)) ?? "null") as Edits | null;
    if (Array.isArray(edits?.items) && edits.purchasedAt) return edits;
  } catch {
    // Not ours or cut short: start from the scan.
  }
  return { items: receipt.items, purchasedAt: withPurchaseTime(receipt).purchasedAt };
}

const hasName = (i: ReceiptItem) => Boolean(itemNames(i).title);
const isBlank = (i: ReceiptItem) => !hasName(i) && !i.lineTotalCents && !i.quantityText.trim();

/** How the items compare with the total printed on the receipt. */
function Balance({ total, printed, taxCents }: { total: number; printed: number; taxCents: number }) {
  const off = total - printed;
  return (
    <div className="balance" data-state={off === 0 ? "even" : off < 0 ? "short" : "over"}>
      <div className="balance-figures">
        <strong>{formatUsd(total)}</strong>
        {off !== 0 ? <span> / {formatUsd(printed)}</span> : taxCents ? <small> with {formatUsd(taxCents)} tax</small> : null}
      </div>
      <div className="balance-bar" aria-hidden="true">
        <span style={{ width: `${printed ? Math.min(100, (total / printed) * 100) : 100}%` }} />
      </div>
      <div className="balance-note">
        {off === 0 ? (
          <>
            <CheckIcon size={14} strokeWidth={2.6} /> Matches the receipt
          </>
        ) : (
          `${formatUsd(Math.abs(off))} ${off < 0 ? "short" : "too much"}`
        )}
      </div>
    </div>
  );
}

/** Check and correct what was read from a receipt, then save it. */
export function ReviewReceipt({ receipt, onSaved, onDiscarded }: {
  receipt: ReceiptRecord;
  onSaved: (receipt: ReceiptRecord) => void;
  onDiscarded: () => void;
}) {
  const [initial] = useState(() => savedEdits(receipt));
  const [edits, setEdits] = useState(initial);
  const { items, purchasedAt } = edits;
  const [removed, setRemoved] = useState<Removed[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [hint] = useState(() => !stored(HINT_KEY));
  // The first card moves once to show that cards do, unless someone has swiped already.
  const [peekId, setPeekId] = useState(hint ? initial.items[0]?.id : undefined);
  const [showUnnamed, setShowUnnamed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const photo = useRef<HTMLDialogElement>(null);
  const [photoMissing, setPhotoMissing] = useState(false);
  const photoUrl = `/api/receipts/${receipt.id}/image`;

  const taxCents = receipt.taxCents ?? 0;
  const total = useMemo(() => items.reduce((sum, i) => sum + i.lineTotalCents, taxCents), [items, taxCents]);
  const printed = receipt.totalCents;
  // Until it's changed, a date the receipt didn't have is only when it was scanned.
  const dateGuessed = receipt.dateMissing && purchasedAt === withPurchaseTime(receipt).purchasedAt;

  // Keep edits on this device until they are saved, so leaving the page doesn't lose them.
  useEffect(() => {
    if (edits !== initial) store(draftKey(receipt.id), JSON.stringify(edits));
  }, [edits, initial, receipt.id]);

  // Touching anything else closes an open card, and so does Escape.
  useEffect(() => {
    if (!openId) return;
    const onTouch = (e: Event) => {
      if (!(e.target as Element).closest('.swipe[data-open="true"]')) setOpenId(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenId(null);
    document.addEventListener("pointerdown", onTouch);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onTouch);
      document.removeEventListener("keydown", onKey);
    };
  }, [openId]);

  const setItems = (change: (items: ReceiptItem[]) => ReceiptItem[]) => setEdits((e) => ({ ...e, items: change(e.items) }));
  const nameField = (id: string) => list.current?.querySelector<HTMLTextAreaElement>(`[data-item="${id}"] textarea`);

  function addItem() {
    const id = `${NEW}${Date.now()}`;
    // Rendered at once so the focus happens inside the tap; iPhones only raise the keyboard then.
    flushSync(() =>
      setItems((all) => [...all, { id, name: "", quantityText: "", lineTotalCents: 0, category: "other", necessity: "unknown" }])
    );
    nameField(id)?.focus();
  }

  function startUndoTimer() {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => {
      // Don't take the button away from under someone about to press it.
      if (undoButton.current?.matches(":focus-visible, :hover")) startUndoTimer();
      else setRemoved([]);
    }, UNDO_MS);
  }

  function deleteItem(item: ReceiptItem) {
    const byKeyboard = document.activeElement?.matches(":focus-visible") && list.current?.contains(document.activeElement);
    const index = items.findIndex((i) => i.id === item.id);
    flushSync(() => {
      setItems((all) => all.filter((i) => i.id !== item.id));
      if (!isBlank(item)) setRemoved((r) => [...r, { item, index }]);
      setOpenId(null);
    });
    dismissHint();
    startUndoTimer();
    if (byKeyboard) undoButton.current?.focus();
  }

  function undo(byKeyboard: boolean) {
    flushSync(() => {
      setItems((all) => {
        const next = [...all];
        for (const { item, index } of [...removed].reverse()) next.splice(index, 0, item);
        return next;
      });
      setRemoved([]);
    });
    if (byKeyboard) nameField(removed[0].item.id)?.focus();
  }

  /** They know now; the hint is gone next time. Hiding it at once would move the list under their finger. */
  function dismissHint() {
    store(HINT_KEY, "1");
    setPeekId(undefined);
  }

  async function save() {
    const kept = items.filter((i) => !isBlank(i));
    const unnamed = kept.find((i) => !hasName(i));
    if (unnamed) {
      setShowUnnamed(true);
      nameField(unnamed.id)?.focus();
      return;
    }
    setSaving(true);
    setError("");
    try {
      await sendJson(`/api/receipts/${receipt.id}`, "PATCH", {
        merchant: receipt.merchant,
        purchasedAt,
        items: kept.map((i) => ({
          // Which scanned item this was, so a corrected guess can be learned from. Added items have none.
          id: i.id.startsWith(NEW) ? undefined : i.id,
          name: i.name.trim() || i.productName?.trim() || i.shortName?.trim(),
          productName: i.productName?.trim() || undefined,
          shortName: i.shortName?.trim() || undefined,
          quantityText: i.quantityText.trim(),
          quantityGrams: i.quantityGrams,
          lineTotalCents: i.lineTotalCents,
          category: i.category,
          necessity: i.necessity
        }))
      });
      const res = await sendJson<{ receipt: ReceiptRecord }>(`/api/receipts/${receipt.id}/approve`, "POST");
      store(draftKey(receipt.id), null);
      onSaved(res.receipt);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the receipt");
      setSaving(false);
    }
  }

  async function discard() {
    if (!window.confirm("Discard this scan? The photo and its items are deleted.")) return;
    try {
      await fetch(`/api/receipts/${receipt.id}`, { method: "DELETE" });
    } finally {
      store(draftKey(receipt.id), null);
      onDiscarded();
    }
  }

  return (
    <div className="page review">
      <header className="review-head">
        <Link href="/receipts" className="btn btn-icon" aria-label="Back to receipts. Your changes are kept on this device.">
          <BackIcon size={20} />
        </Link>
        <h1 className="page-title">Review {pluralize(items.length, "item")}</h1>
        <button type="button" className="btn review-photo-btn" onClick={() => photo.current?.showModal()}>
          Photo
        </button>
      </header>

      <div className="review-main">
        <label className="well review-date">
          <span className="well-label">
            Purchased
            {dateGuessed ? <span className="estimate">~ Estimate</span> : null}
          </span>
          <input
            type="datetime-local"
            aria-describedby={dateGuessed ? "date-guessed" : undefined}
            value={purchasedAt.slice(0, 16)}
            onChange={(e) => {
              const { value } = e.target;
              if (value) setEdits((d) => ({ ...d, purchasedAt: new Date(`${value}Z`).toISOString() }));
            }}
          />
          {dateGuessed ? (
            <span className="review-date-note" id="date-guessed">
              No date was read from the receipt, so this is when you scanned it. Change it if you shopped earlier.
            </span>
          ) : null}
        </label>

        {total !== printed ? (
          <div className="alert" role="status">
            <AlertIcon size={20} />
            <span>
              <strong>{formatUsd(Math.abs(total - printed))} {total < printed ? "is missing" : "too much"}.</strong> The receipt says{" "}
              {formatUsd(printed)}, but these items{taxCents ? ` and ${formatUsd(taxCents)} tax` : ""} add up to {formatUsd(total)}.{" "}
              <button type="button" className="link" onClick={() => photo.current?.showModal()}>
                Compare with the photo
              </button>
            </span>
          </div>
        ) : null}

        {receipt.lookupUnavailable ? (
          <div className="alert alert-calm" role="status">
            <AlertIcon size={20} /> Couldn&apos;t look items up this time, so check names, amounts and categories.
          </div>
        ) : null}

        <p className="legend">
          Amount is how much you bought, like 1.5 lb or a 12 pack.
          {items.some((i) => isEstimate(i.quantityText)) ? (
            <>
              {" "}
              <span className="estimate">~ Estimate</span> marks a guess that wasn&apos;t on the receipt; type over it to correct it.
            </>
          ) : null}
          {hint ? <span className="legend-swipe"> Swipe an item left to delete it.</span> : null}
        </p>

        <div className="review-list" ref={list}>
          {items.map((item) => (
            <SwipeToDelete
              key={item.id}
              id={item.id}
              label={itemNames(item).title || "this item"}
              open={openId === item.id}
              peek={peekId === item.id}
              onOpenChange={(open) => {
                setOpenId(open ? item.id : null);
                if (open) dismissHint();
              }}
              onDelete={() => deleteItem(item)}
            >
              <ReviewItem
                item={item}
                unnamed={showUnnamed && !hasName(item) && !isBlank(item)}
                onChange={(patch) => setItems((all) => all.map((x) => (x.id === item.id ? { ...x, ...patch } : x)))}
              />
            </SwipeToDelete>
          ))}
          <button type="button" className="add-item" onClick={addItem}>
            <PlusIcon size={18} /> Add an item
          </button>
        </div>
      </div>

      <aside className="review-aside">
        <button type="button" className="review-photo" hidden={photoMissing} aria-label="Enlarge the photo" onClick={() => photo.current?.showModal()}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a private photo from our own API, already sized */}
          <img src={photoUrl} alt="The receipt" onError={() => setPhotoMissing(true)} />
        </button>
        <details className="raw">
          <summary>Text read from the photo</summary>
          <pre>{receipt.rawOcrText}</pre>
        </details>
        <button type="button" className="btn btn-ghost btn-danger review-discard" onClick={discard}>
          Discard this scan
        </button>
      </aside>

      <dialog ref={photo} className="photo-dialog" aria-label="Receipt photo" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <button type="button" className="btn btn-icon" aria-label="Close" onClick={() => photo.current?.close()}>
          <CloseIcon size={20} />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
        {photoMissing ? <p>This receipt&apos;s photo can&apos;t be opened.</p> : <img src={photoUrl} alt="The receipt" />}
      </dialog>

      <div className="review-bar">
        <div className="toast-slot" role="status">
          {removed.length ? (
            <div className="toast">
              <span>{removed.length > 1 ? `Deleted ${removed.length} items` : `Deleted ${itemNames(removed[0].item).title || "item"}`}</span>
              <button ref={undoButton} type="button" onClick={(e) => undo(e.detail === 0)}>
                Undo
              </button>
            </div>
          ) : null}
        </div>
        {error ? (
          <div className="alert alert-error" role="alert">
            <AlertIcon size={18} /> {error}
          </div>
        ) : null}
        <div className="review-bar-row">
          <Balance total={total} printed={printed} taxCents={taxCents} />
          <button type="button" className="btn btn-primary btn-lg" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save receipt"}
          </button>
        </div>
      </div>
    </div>
  );
}
