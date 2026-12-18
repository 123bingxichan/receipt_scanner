"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CategoryBars, ColumnChart, type Column } from "@/components/charts";
import { BookIcon, ChevronIcon, ReceiptIcon, ScanIcon } from "@/components/icons";
import { Card, Empty, Loading, PageHead, Segmented, Stat } from "@/components/ui";
import { useApi } from "@/lib/client/fetch";
import { categoryLabel, formatDate, formatUsd, pluralize, wallNow } from "@/lib/format";
import type { RecipeRecord } from "@/lib/recipes/validation";
import type { ItemCategory, ReceiptRecord } from "@/lib/types";

type Range = "1w" | "1m" | "3m" | "1y" | "all";
const RANGES: Array<{ id: Range; label: string; days?: number; name: string }> = [
  { id: "1w", label: "1W", days: 7, name: "the last 7 days" },
  { id: "1m", label: "1M", days: 30, name: "the last 30 days" },
  { id: "3m", label: "3M", days: 91, name: "the last 3 months" },
  { id: "1y", label: "1Y", days: 365, name: "the last year" },
  { id: "all", label: "All", name: "all time" }
];
type Grain = "day" | "week" | "month";
const GRAINS: Array<{ id: Grain; label: string }> = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" }
];
const DAY = 86_400_000;

/** Bars per day for up to a month, per week up to about four months, then per month. */
function defaultGrain(spanDays: number): Grain {
  return spanDays <= 31 ? "day" : spanDays <= 120 ? "week" : "month";
}

/** Start of the day, week (Monday) or month holding t. Times are local clock time stored as UTC. */
function startOf(t: number, grain: Grain): number {
  const d = new Date(t);
  const [y, m, day] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
  if (grain === "month") return Date.UTC(y, m);
  if (grain === "week") return Date.UTC(y, m, day - ((d.getUTCDay() + 6) % 7));
  return Date.UTC(y, m, day);
}

function nextStart(t: number, grain: Grain): number {
  const d = new Date(t);
  if (grain === "month") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1);
  return t + (grain === "week" ? 7 : 1) * DAY;
}

function bucket(receipts: ReceiptRecord[], from: number, to: number, grain: Grain): Column[] {
  const columns: Column[] = [];
  const byKey = new Map<number, Column>();
  const fewDays = grain === "day" && to - from <= 8 * DAY;
  for (let t = startOf(from, grain); t <= to; t = nextStart(t, grain)) {
    const iso = new Date(t).toISOString();
    const column: Column =
      grain === "month"
        ? { key: iso, label: formatDate(iso, { month: "short" }), title: formatDate(iso, { month: "long", year: "numeric" }), cents: 0 }
        : grain === "week"
          ? { key: iso, label: formatDate(iso), title: `Week of ${formatDate(iso)}`, cents: 0 }
          : {
              key: iso,
              label: fewDays ? formatDate(iso, { weekday: "short" }) : formatDate(iso),
              title: formatDate(iso, { weekday: "long", month: "short", day: "numeric" }),
              cents: 0
            };
    columns.push(column);
    byKey.set(t, column);
  }
  for (const r of receipts) {
    const column = byKey.get(startOf(Date.parse(r.purchasedAt), grain));
    if (column) column.cents += r.totalCents;
  }
  return columns;
}

export function Dashboard() {
  const receiptsApi = useApi<{ receipts: ReceiptRecord[] }>("/api/receipts?status=APPROVED");
  const recipesApi = useApi<{ recipes: RecipeRecord[] }>("/api/recipes");
  const [range, setRange] = useState<Range>("all");
  // Bars per day, week or month; null follows the range (per day for a week or a month).
  const [grain, setGrain] = useState<Grain | null>(null);
  const receipts = useMemo(() => receiptsApi.data?.receipts ?? [], [receiptsApi.data]);

  const view = useMemo(() => {
    const now = wallNow();
    const spec = RANGES.find((r) => r.id === range)!;
    const earliest = Math.min(now, ...receipts.map((r) => Date.parse(r.purchasedAt)));
    // Whole days: "the last 7 days" is today and the six days before it.
    const from = spec.days ? startOf(now, "day") - (spec.days - 1) * DAY : startOf(earliest, "day");
    const inRange = receipts.filter((r) => Date.parse(r.purchasedAt) >= from);
    const total = inRange.reduce((s, r) => s + r.totalCents, 0);
    const previous = spec.days
      ? receipts
          .filter((r) => {
            const t = Date.parse(r.purchasedAt);
            return t >= from - spec.days! * DAY && t < from;
          })
          .reduce((s, r) => s + r.totalCents, 0)
      : null;
    const byCategory = new Map<ItemCategory, number>();
    let items = 0;
    for (const r of inRange) {
      for (const item of r.items) {
        items++;
        byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + item.lineTotalCents);
      }
    }
    const categories = [...byCategory.entries()]
      .map(([category, cents]) => ({ category, cents }))
      .filter((c) => c.cents > 0)
      .sort((a, b) => b.cents - a.cents);
    const spanDays = Math.max(1, Math.ceil((now - from) / DAY));
    const by = grain ?? defaultGrain(spanDays);
    const perDay = Math.round(total / spanDays);
    return { spec, inRange, total, previous, items, categories, by, perDay, spanDays, columns: bucket(inRange, from, now, by) };
  }, [receipts, range, grain]);

  if (receiptsApi.loading && !receiptsApi.data) return <Loading />;

  const recipes = recipesApi.data?.recipes ?? [];
  const delta = view.previous === null ? null : view.total - view.previous;

  return (
    <div className="page">
      <PageHead
        title="Dashboard"
        sub={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        actions={
          <Link href="/scan" className="btn btn-primary">
            <ScanIcon size={18} /> Scan receipt
          </Link>
        }
      />

      {receiptsApi.error ? <div className="alert alert-error">{receiptsApi.error}</div> : null}

      {receipts.length === 0 ? (
        <Card>
          <Empty icon={<ReceiptIcon />} title="No receipts yet">
            <p>Scan a grocery receipt and your spending shows up here.</p>
            <Link href="/scan" className="btn btn-primary">
              Scan your first receipt
            </Link>
          </Empty>
        </Card>
      ) : (
        <>
          <Card>
            <div className="spread" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
              <div>
                <div className="eyebrow">Spent {range === "all" ? "in total" : `in ${view.spec.name}`}</div>
                <div className="hero-figure">{formatUsd(view.total)}</div>
                <div className="hero-delta">
                  {formatUsd(view.perDay)} a day on average
                </div>
                <div className="hero-delta">
                  {delta === null
                    ? `${pluralize(view.inRange.length, "receipt")} since ${formatDate(new Date(Math.min(...receipts.map((r) => Date.parse(r.purchasedAt)))).toISOString(), { month: "short", year: "numeric" })}`
                    : delta === 0
                      ? "Same as the period before"
                      : `${delta > 0 ? "▲" : "▼"} ${formatUsd(Math.abs(delta))} ${delta > 0 ? "more" : "less"} than the period before`}
                </div>
              </div>
              <div className="stack" style={{ alignItems: "flex-end", gap: 8 }}>
                <Segmented
                  label="Time range"
                  value={range}
                  options={RANGES}
                  onChange={(r) => {
                    setRange(r);
                    setGrain(null);
                  }}
                />
                <Segmented label="Bars per" value={view.by} options={GRAINS} onChange={setGrain} />
              </div>
            </div>
            <div style={{ marginTop: 22 }}>
              <ColumnChart
                columns={view.columns}
                label={`Spending per ${view.by} over ${view.spec.name}`}
              />
            </div>
          </Card>

          <div className="stat-grid">
            <Stat label="Receipts" value={view.inRange.length} />
            <Stat label="Items bought" value={view.items} />
            <Stat
              label="Average receipt"
              value={view.inRange.length ? formatUsd(Math.round(view.total / view.inRange.length)) : "—"}
            />
            <Stat
              label="Biggest category"
              value={view.categories[0] ? categoryLabel(view.categories[0].category) : "—"}
              note={view.categories[0] ? formatUsd(view.categories[0].cents) : undefined}
            />
          </div>

          <div className="grid-2">
            <Card title="Where it goes" sub={`By category, ${view.spec.name}`}>
              {view.categories.length ? <CategoryBars rows={view.categories} /> : <p className="muted">No items in this range.</p>}
            </Card>
            <div className="stack" style={{ gap: 18, alignContent: "start" }}>
              <Card
                title="Recent receipts"
                actions={
                  <Link href="/receipts" className="btn btn-ghost btn-sm">
                    See all <ChevronIcon size={16} />
                  </Link>
                }
              >
                <div className="list">
                  {receipts.slice(0, 4).map((r) => (
                    <Link key={r.id} href={`/receipts#${r.id}`} className="list-row">
                      <span className="icon-tile">
                        <ReceiptIcon size={18} />
                      </span>
                      <div className="list-main">
                        <div className="list-title">{formatDate(r.purchasedAt, { weekday: "short", month: "short", day: "numeric" })}</div>
                        <div className="list-sub">{pluralize(r.items.length, "item")}</div>
                      </div>
                      <div className="list-end">{formatUsd(r.totalCents)}</div>
                    </Link>
                  ))}
                </div>
              </Card>
              <Card
                title="Recipes"
                actions={
                  <Link href="/recipes/new" className="btn btn-ghost btn-sm">
                    New recipe
                  </Link>
                }
              >
                {recipes.length ? (
                  <div className="list">
                    {recipes.slice(0, 3).map((r) => (
                      <Link key={r.id} href={`/recipes/${r.id}`} className="list-row">
                        <span className="icon-tile">
                          <BookIcon size={18} />
                        </span>
                        <div className="list-main">
                          <div className="list-title">{r.name}</div>
                          <div className="list-sub">Serves {r.servings}</div>
                        </div>
                        <div className="list-end">
                          {r.estimate ? formatUsd(Math.round(r.estimate.totalCents / r.servings)) : "—"}
                          <div className="list-sub" style={{ fontWeight: 500 }}>
                            per serving
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="muted small">Add a recipe to see what it costs to make, per serving.</p>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
