"use client";

import { useId, useState, type TextareaHTMLAttributes } from "react";
import { CategoryIcon, ChevronIcon } from "@/components/icons";
import { CATEGORIES, isEstimate, itemNames, parseUsd, plainAmount } from "@/lib/format";
import type { ItemCategory, ReceiptItem } from "@/lib/types";

/** A one-line field that grows taller when its text is too long for the width. */
function GrowingField({ value, className = "", ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  return (
    <span className={`grow ${className}`} data-text={`${value || rest.placeholder || ""} `}>
      <textarea
        rows={1}
        enterKeyHint="done"
        value={value}
        {...rest}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          e.currentTarget.blur();
        }}
      />
    </span>
  );
}

/** A price that can be typed freely ("7.5") and settles as "7.50" when left. */
function PriceField({ cents, onChange, id }: { cents: number; onChange: (cents: number) => void; id: string }) {
  const [typed, setTyped] = useState<string | null>(null);
  const settled = cents ? (cents / 100).toFixed(2) : "";
  return (
    <span className="price">
      <span aria-hidden="true">$</span>
      <input
        id={id}
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        placeholder="0.00"
        value={typed ?? settled}
        aria-invalid={typed !== null && parseUsd(typed) === null}
        onFocus={(e) => {
          setTyped(settled);
          const input = e.currentTarget;
          requestAnimationFrame(() => input.select());
        }}
        onChange={(e) => {
          setTyped(e.target.value);
          const next = parseUsd(e.target.value);
          if (next !== null) onChange(next);
        }}
        onBlur={() => setTyped(null)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </span>
  );
}

/** One scanned item: its names, then its category, then cost and amount side by side. */
export function ReviewItem({ item, unnamed, onChange }: {
  item: ReceiptItem;
  /** It can't be saved because it has no name. */
  unnamed: boolean;
  onChange: (patch: Partial<ReceiptItem>) => void;
}) {
  const id = useId();
  const [showNames, setShowNames] = useState(false);
  const names = itemNames(item);
  // While the top name is being edited it may be empty; it falls back again when left.
  const title = item.shortName ?? names.title;
  const estimate = isEstimate(item.quantityText);

  return (
    <article className="item" aria-label={names.title || "New item"}>
      <div className="item-names">
        <GrowingField
          className="item-title"
          aria-label="Name"
          aria-invalid={unnamed}
          aria-describedby={unnamed ? `${id}-unnamed` : undefined}
          placeholder={names.title || "Item name"}
          maxLength={80}
          value={title}
          onChange={(e) => onChange({ shortName: e.target.value.replace(/\n/g, " ") })}
          onBlur={() => item.shortName !== undefined && !item.shortName.trim() && onChange({ shortName: undefined })}
        />
        {unnamed ? (
          <p className="item-error" id={`${id}-unnamed`}>
            Give this a name, or delete it.
          </p>
        ) : null}
        {names.detail && !showNames ? (
          <button type="button" className="item-detail" aria-expanded={false} onClick={() => setShowNames(true)}>
            <span>{names.detail}</span>
            <ChevronIcon size={14} />
          </button>
        ) : null}
        {showNames ? (
          <div className="item-more">
            <label>
              Full name
              <input
                className="input"
                value={item.productName ?? ""}
                maxLength={200}
                onChange={(e) => onChange({ productName: e.target.value })}
              />
            </label>
            <label>
              Printed on the receipt
              <input className="input" value={item.name} maxLength={300} onChange={(e) => onChange({ name: e.target.value })} />
            </label>
            <button type="button" className="btn btn-sm" onClick={() => setShowNames(false)}>
              Done
            </button>
          </div>
        ) : null}
      </div>

      <div className="item-fields">
        <div className="well well-category">
          <CategoryIcon category={item.category} size={20} />
          <select aria-label="Category" value={item.category} onChange={(e) => onChange({ category: e.target.value as ItemCategory })}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <span className="well-label" aria-hidden="true">
            Category
          </span>
          <ChevronIcon size={16} />
        </div>
        <label className="well" htmlFor={`${id}-cost`}>
          <span className="well-label">Cost</span>
          <PriceField id={`${id}-cost`} cents={item.lineTotalCents} onChange={(lineTotalCents) => onChange({ lineTotalCents })} />
        </label>
        <label className="well" htmlFor={`${id}-amount`}>
          <span className="well-label">
            Amount
            {estimate ? <span className="estimate">~ Estimate</span> : null}
          </span>
          <GrowingField
            id={`${id}-amount`}
            className={item.quantityText.length > 15 ? "grow-long" : ""}
            placeholder="1.5 lb, 12 pack"
            autoComplete="off"
            maxLength={100}
            value={plainAmount(item.quantityText)}
            // Typing over an estimate drops its "~": it's now what you say it is.
            onChange={(e) => onChange({ quantityText: e.target.value.replace(/\n/g, " ") })}
          />
        </label>
      </div>
    </article>
  );
}
