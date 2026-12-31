"use client";

import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "@/components/icons";
import { zoomAt } from "@/components/zoom";

/** The entry added to the browser's history while a photo is open, so that going back closes the photo. */
const OPEN_PHOTO = "receiptPhoto";
const isOurs = () => Boolean((window.history.state as Record<string, unknown> | null)?.[OPEN_PHOTO]);

/**
 * A receipt's photo, over the page it belongs to. Close it with its button, Escape, a tap beside it, or by
 * going back (on iPhones, a swipe from the edge). Pinch or double-tap to zoom, drag to look around.
 */
export function PhotoDialog({ receiptId, open, onClose }: { receiptId: string | null; open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const zoom = useRef(1);
  const close = useRef(onClose);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const frame = dialog.current;
    if (!open || !frame) return;
    setMissing(false);
    zoom.current = 1;
    frame.showModal();
    if (!isOurs()) window.history.pushState({ [OPEN_PHOTO]: true }, "");
    const onBack = () => {
      if (!isOurs()) close.current();
    };
    window.addEventListener("popstate", onBack);
    return () => {
      window.removeEventListener("popstate", onBack);
      frame.close();
    };
  }, [open]);

  useEffect(() => {
    const frame = dialog.current;
    if (!open || !frame) return;

    const zoomTo = (next: number, clientX: number, clientY: number) => {
      const photo = image.current;
      if (!photo) return;
      const box = frame.getBoundingClientRect();
      const view = zoomAt(
        { zoom: zoom.current, left: frame.scrollLeft, top: frame.scrollTop },
        next,
        { x: clientX - box.left, y: clientY - box.top }
      );
      zoom.current = view.zoom;
      photo.style.width = `${view.zoom * 100}%`;
      frame.scrollTo({ left: view.left, top: view.top, behavior: "instant" });
    };

    let pinch: { distance: number; zoom: number } | null = null;
    const between = ([a, b]: TouchList | Touch[]) => ({
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2
    });
    const onTouchStart = (e: TouchEvent) => {
      pinch = e.touches.length === 2 ? { distance: between(e.touches).distance, zoom: zoom.current } : null;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const now = between(e.touches);
      zoomTo((pinch.zoom * now.distance) / pinch.distance, now.x, now.y);
    };
    const onDoubleClick = (e: MouseEvent) => {
      if (e.target === image.current) zoomTo(zoom.current > 1 ? 1 : 2.5, e.clientX, e.clientY);
    };
    // A trackpad pinch arrives as a wheel turn with Ctrl held.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomTo(zoom.current * Math.exp(-e.deltaY / 200), e.clientX, e.clientY);
    };
    // Safari's own pinch would zoom the whole page, and leave it zoomed once the photo is closed.
    const onGesture = (e: Event) => e.preventDefault();

    frame.addEventListener("touchstart", onTouchStart, { passive: true });
    frame.addEventListener("touchmove", onTouchMove, { passive: false });
    frame.addEventListener("dblclick", onDoubleClick);
    frame.addEventListener("wheel", onWheel, { passive: false });
    frame.addEventListener("gesturestart", onGesture);
    return () => {
      frame.removeEventListener("touchstart", onTouchStart);
      frame.removeEventListener("touchmove", onTouchMove);
      frame.removeEventListener("dblclick", onDoubleClick);
      frame.removeEventListener("wheel", onWheel);
      frame.removeEventListener("gesturestart", onGesture);
    };
  }, [open]);

  /** Going back is what closes it, so that no leftover entry is waiting in the history. */
  const goBack = () => (isOurs() ? window.history.back() : onClose());

  return (
    <dialog
      ref={dialog}
      className="photo-dialog"
      aria-label="Receipt photo"
      onCancel={(e) => {
        e.preventDefault();
        goBack();
      }}
      onClick={(e) => e.target === e.currentTarget && goBack()}
    >
      {open && receiptId ? (
        <>
          <button type="button" className="btn btn-icon" aria-label="Close" onClick={goBack}>
            <CloseIcon size={20} />
          </button>
          {missing ? (
            <p>This receipt&apos;s photo can&apos;t be opened.</p>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- a private photo from our own API, already sized
            <img ref={image} src={`/api/receipts/${receiptId}/image`} alt="The receipt" onError={() => setMissing(true)} />
          )}
        </>
      ) : null}
    </dialog>
  );
}
