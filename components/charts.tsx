"use client";

import { useState, type ReactNode } from "react";
import { CategoryIcon } from "@/components/icons";
import { categoryColor, categoryLabel, formatUsd, formatUsdCompact } from "@/lib/format";
import type { ItemCategory } from "@/lib/types";

export interface Column {
  key: string;
  /** Short axis label ("Dec 8", "Mar"). */
  label: string;
  /** Full label for the tooltip and table ("Week of Dec 8"). */
  title: string;
  cents: number;
}

/** Round the axis top up to a clean step so ticks read 0 / $25 / $50. */
function niceMax(max: number): number {
  if (max <= 0) return 1000;
  const dollars = max / 100;
  const magnitude = 10 ** Math.floor(Math.log10(dollars));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => dollars / s <= 4) ?? magnitude * 10;
  return Math.ceil(dollars / step) * step * 100;
}

/** One series of columns over time, with a hover/focus tooltip and a table view. */
export function ColumnChart({ columns, label, controls }: {
  columns: Column[];
  label: string;
  /** Shown under the chart, beside the table switch. */
  controls?: ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const top = niceMax(Math.max(0, ...columns.map((c) => c.cents)));
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  // Label every column when few; otherwise about eight evenly spaced labels.
  const every = Math.max(1, Math.ceil(columns.length / 8));

  return (
    <div>
      {asTable ? (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">{label}</caption>
            <thead>
              <tr>
                <th>Period</th>
                <th className="num">Spent</th>
              </tr>
            </thead>
            <tbody>
              {columns.map((c) => (
                <tr key={c.key}>
                  <td>{c.title}</td>
                  <td className="num">{formatUsd(c.cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="cols" role="img" aria-label={label} onMouseLeave={() => setActive(null)}>
          <div className="cols-axis" aria-hidden="true">
            {ticks.map((t) => (
              <span key={t} style={{ bottom: `calc(22px + ${t} * (100% - 22px))` }}>
                {formatUsdCompact(top * t)}
              </span>
            ))}
          </div>
          <div className="cols-plot">
            {ticks.slice(1).map((t) => (
              <div key={t} className="cols-grid" style={{ bottom: `${t * 100}%` }} />
            ))}
            <div className="cols-bars" data-dense={columns.length > 60}>
              {columns.map((c, i) => (
                <button
                  key={c.key}
                  type="button"
                  className="col"
                  data-active={i === active}
                  aria-label={`${c.title}: ${formatUsd(c.cents)}`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                >
                  <span className="col-bar" style={{ height: `${(c.cents / top) * 100}%` }} />
                  {i % every === 0 ? <span className="col-label">{c.label}</span> : null}
                </button>
              ))}
            </div>
            {active !== null && columns[active] ? (
              <div
                className="tooltip"
                style={{
                  // Kept inside the plot, so the first and last bars' labels aren't cut off.
                  left: `clamp(56px, ${((active + 0.5) / columns.length) * 100}%, calc(100% - 56px))`,
                  top: `${100 - (columns[active].cents / top) * 100}%`
                }}
              >
                <strong>{formatUsd(columns[active].cents)}</strong>
                {columns[active].title}
              </div>
            ) : null}
          </div>
        </div>
      )}
      <div className="chart-foot">
        {controls}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsTable((v) => !v)}>
          {asTable ? "Show chart" : "Show table"}
        </button>
      </div>
    </div>
  );
}

/** Spend per category, largest first: name, share and amount over a bar scaled to the largest. */
export function CategoryBars({ rows }: { rows: Array<{ category: ItemCategory; cents: number }> }) {
  const max = Math.max(1, ...rows.map((r) => r.cents));
  const total = rows.reduce((s, r) => s + r.cents, 0) || 1;
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div className="hbar" key={r.category}>
          <div className="hbar-head">
            <CategoryIcon category={r.category} />
            <span>{categoryLabel(r.category)}</span>
            <span className="hbar-share">{Math.round((r.cents / total) * 100)}%</span>
            <span className="hbar-value">{formatUsd(r.cents)}</span>
          </div>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${((r.cents / max) * 100).toFixed(2)}%`, background: categoryColor(r.category) }} />
          </div>
        </div>
      ))}
    </div>
  );
}
