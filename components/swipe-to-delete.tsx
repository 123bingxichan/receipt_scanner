"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { TrashIcon } from "@/components/icons";
import { dragOffset, dragSpeed, restsOpen, REVEAL, swipeAxis, type Sample } from "@/components/swipe";

const FIELD = "input, textarea, select, button, a";
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** A mouse gets a visible delete button instead, so it needs no hint. */
const hasMouse = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/**
 * A card that slides left to show a delete button behind it. Up and down still scrolls the page.
 * A finger can start anywhere on the card; a mouse has to start outside its fields, where dragging selects text.
 */
export function SwipeToDelete({ id, label, open, peek = false, onOpenChange, onDelete, children }: {
  id: string;
  /** What gets deleted, for screen readers. */
  label: string;
  open: boolean;
  /** Slide open a little and back once, to show that the card moves. */
  peek?: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; from: number; axis: "x" | null; samples: Sample[] } | null>(null);
  const swiped = useRef(false);

  const moveTo = (x: number) => {
    if (card.current) card.current.style.transform = x ? `translateX(${x}px)` : "";
  };

  useEffect(() => moveTo(open ? -REVEAL : 0), [open]);

  useEffect(() => {
    const el = root.current;
    if (!peek || !el || reducedMotion() || hasMouse()) return;
    // The button shows only from the moment the card starts to move.
    let slide: Animation | undefined;
    const done = () => delete el.dataset.peek;
    const timer = setTimeout(() => {
      el.dataset.peek = "true";
      slide = card.current!.animate(
        [
          { transform: "none", easing: "cubic-bezier(.2,.8,.2,1)" },
          { transform: "translateX(-58px)", offset: 0.4 },
          { transform: "translateX(-58px)", offset: 0.6, easing: "cubic-bezier(.4,0,.2,1)" },
          { transform: "none" }
        ],
        1300
      );
      slide.onfinish = done;
    }, 600);
    return () => {
      clearTimeout(timer);
      slide?.cancel();
      done();
    };
  }, [peek]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    swiped.current = false;
    if (!e.isPrimary || e.button !== 0) return;
    const target = e.target as Element;
    if (target.closest(".swipe-behind")) return;
    if (e.pointerType === "mouse" && target.closest(FIELD)) return;
    // Someone typing in this card moves the caret and selects text; that must not slide it away.
    const active = document.activeElement;
    if (active?.matches("input, textarea") && card.current?.contains(active)) return;
    drag.current = { x: e.clientX, y: e.clientY, from: open ? -REVEAL : 0, axis: null, samples: [] };
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    if (!d.axis) {
      const axis = swipeAxis(e.clientX - d.x, e.clientY - d.y);
      if (axis === "y") drag.current = null;
      if (axis !== "x") return;
      d.axis = "x";
      swiped.current = true;
      root.current?.setPointerCapture(e.pointerId);
      root.current?.setAttribute("data-dragging", "true");
    }
    d.samples.push({ x: e.clientX, t: e.timeStamp });
    moveTo(dragOffset(d.from + e.clientX - d.x));
  }

  function release(e: PointerEvent<HTMLDivElement>, canceled: boolean) {
    const d = drag.current;
    drag.current = null;
    root.current?.removeAttribute("data-dragging");
    if (!d?.axis) return;
    const speed = dragSpeed(d.samples, { x: e.clientX, t: e.timeStamp });
    const next = canceled ? open : restsOpen(dragOffset(d.from + e.clientX - d.x), speed);
    moveTo(next ? -REVEAL : 0);
    if (next !== open) onOpenChange(next);
  }

  /** Fold the card away, then report it deleted. */
  function remove() {
    const el = root.current;
    if (!el || reducedMotion()) return onDelete();
    const gap = parseFloat(getComputedStyle(el.parentElement!).rowGap) || 0;
    el.style.overflow = "hidden";
    el.animate(
      [
        { height: `${el.offsetHeight}px`, opacity: 1, marginBottom: 0 },
        { height: 0, opacity: 0, marginBottom: `${-gap}px` }
      ],
      { duration: 180, easing: "ease-out", fill: "forwards" }
    ).onfinish = onDelete;
  }

  return (
    <div
      ref={root}
      className="swipe"
      data-item={id}
      data-open={open}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => release(e, false)}
      onPointerCancel={(e) => release(e, true)}
      onClickCapture={(e) => {
        // The end of a swipe is not a tap on whatever was under the finger.
        if (swiped.current) {
          swiped.current = false;
          e.preventDefault();
          e.stopPropagation();
        } else if (open && !(e.target as Element).closest(".swipe-behind")) onOpenChange(false);
      }}
    >
      <button
        type="button"
        className="swipe-behind"
        aria-label={`Delete ${label}`}
        aria-hidden={!open}
        tabIndex={open ? 0 : -1}
        style={{ width: REVEAL - 8 }}
        onClick={remove}
      >
        <TrashIcon size={24} />
      </button>
      <div ref={card} className="swipe-card" inert={open}>
        {children}
        {/* The same action for a mouse, a keyboard or a screen reader; on a touch screen it shows only when focused. */}
        <button type="button" className="swipe-alt" aria-label={`Delete ${label}`} title="Delete" onClick={remove}>
          <TrashIcon size={18} />
        </button>
      </div>
    </div>
  );
}
