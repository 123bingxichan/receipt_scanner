"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { BasketIcon, SearchIcon } from "@/components/icons";
import { Card, CategoryTag, Empty, LoadFailed, Loading, PageHead, Segmented } from "@/components/ui";
import { sendJson, useApi } from "@/lib/client/fetch";
import { CATEGORIES, categoryColor, formatDate, formatDateLong, formatUsd, pluralize, wallNow } from "@/lib/format";
import {
  buildPantry,
  formatAmount,
  type PantryItem,
  type PantryPurchase,
  type PantryUseRecord
} from "@/lib/pantry/estimate";
import type { ItemCategory } from "@/lib/types";

type Show = "on_hand" | "all";
type Sort = "recent" | "low" | "often";

const ON_HAND = new Set(["plenty", "low", "on_hand"]);
const isOnHand = (item: PantryItem) => ON_HAND.has(item.status);
const DAY = 86_400_000;

/** Price per pound from what was paid and the weight bought; "≈" when the weight is a guess. */
function perPound(p: PantryPurchase): string | null {
  if (!p.grams || p.grams <= 0) return null;
  return `${p.amountText.startsWith("~") ? "≈" : ""}${formatUsd(Math.round((p.priceCents / p.grams) * 453.592))}/lb`;
}

/** The estimated amount left, shown beside each item. */
function AmountLeft({ item, now }: { item: PantryItem; now: number }) {
  const soon = item.goesOffAt && Date.parse(item.goesOffAt) - now < 2 * DAY;
  if (item.status === "plenty" || item.status === "low") {
    return (
      <div className="left">
        <div className="left-value">≈{formatAmount(item.gramsLeft ?? 0)} left</div>
        <div className="meter" data-low={item.status === "low"} aria-hidden="true">
          <span style={{ width: `${Math.max(4, Math.round((item.fractionLeft ?? 0) * 100))}%` }} />
        </div>
        <div className="left-note">
          {item.status === "low" ? "Running low" : soon ? `Use by ${formatDate(item.goesOffAt!)}` : `${Math.round((item.fractionLeft ?? 0) * 100)}% left`}
        </div>
      </div>
    );
  }
  if (item.status === "on_hand") {
    return (
      <div className="left">
        <div className="left-value">On hand</div>
        <div className="left-note">{soon ? `Use by ${formatDate(item.goesOffAt!)}` : "amount unknown"}</div>
      </div>
    );
  }
  return (
    <div className="left">
      <div className="left-value muted">{item.status === "used_up" ? "Used up" : "Probably gone"}</div>
      <div className="left-note">{item.status === "used_up" ? `last bought ${formatDate(item.purchases[0].boughtAt)}` : `keeps ~${item.keepsDays} days`}</div>
    </div>
  );
}

/** One line on how the estimate was reached, so it can be trusted or corrected. */
function explain(item: PantryItem): string {
  const last = item.purchases[0];
  const bought = `Bought ${last.amountText || (last.grams ? formatAmount(last.grams) : "an unknown amount")} on ${formatDate(last.boughtAt)}`;
  const keeps = `keeps about ${pluralize(item.keepsDays, "day")}`;
  if (item.status === "likely_gone") return `${bought}; it ${keeps}, so it's probably been eaten or gone off.`;
  if (item.status === "on_hand") return `${bought}; its weight isn't known, so only cooking or marking it used up changes this. It ${keeps}.`;
  return `${bought}; it ${keeps}. Cooking a recipe that uses it takes the recipe's amount out.`;
}

function describeUse(u: PantryUseRecord): string {
  if (u.grams === null) return "Marked used up";
  return `${formatAmount(u.grams)} for ${u.recipeName ?? "a recipe"}`;
}

export function PantryPage() {
  const { data, loading, error, reload } = useApi<{ purchases: PantryPurchase[]; uses: PantryUseRecord[] }>("/api/pantry");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ItemCategory | "all">("all");
  const [show, setShow] = useState<Show | null>(null);
  const [sort, setSort] = useState<Sort>("recent");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  // Re-read the clock whenever the data loads.
  const now = useMemo(() => (data ? wallNow() : 0), [data]);
  const items = useMemo(() => (data ? buildPantry(data.purchases, data.uses, now) : []), [data, now]);
  const onHandCount = items.filter(isOnHand).length;
  // Show what's on hand, unless nothing is: then everything, so the page isn't empty.
  const showing: Show = show ?? (onHandCount ? "on_hand" : "all");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter(
      (item) =>
        (showing === "all" || isOnHand(item)) &&
        (category === "all" || item.category === category) &&
        (!q || item.label.toLowerCase().includes(q) || item.purchases.some((p) => p.receiptText.toLowerCase().includes(q)))
    );
    const rank = (i: PantryItem) =>
      i.status === "low" ? 0 : i.status === "plenty" ? 1 : i.status === "on_hand" ? 2 : i.status === "likely_gone" ? 3 : 4;
    if (sort === "low") list.sort((a, b) => rank(a) - rank(b) || (a.fractionLeft ?? 1) - (b.fractionLeft ?? 1));
    else if (sort === "often") list.sort((a, b) => b.purchases.length - a.purchases.length);
    else list.sort((a, b) => b.purchases[0].boughtAt.localeCompare(a.purchases[0].boughtAt));
    return list;
  }, [items, query, category, showing, sort]);

  const counts = useMemo(() => {
    const c = new Map<ItemCategory, number>();
    items.filter((i) => showing === "all" || isOnHand(i)).forEach((i) => c.set(i.category, (c.get(i.category) ?? 0) + 1));
    return c;
  }, [items, showing]);

  async function act(run: () => Promise<unknown>) {
    setBusy(true);
    setActionError("");
    try {
      await run();
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "That didn't work");
    } finally {
      setBusy(false);
    }
  }
  const usedUp = (item: PantryItem) =>
    act(() => sendJson("/api/pantry/uses", "POST", { productKey: item.key, usedAt: new Date(wallNow()).toISOString() }));
  const undo = (use: PantryUseRecord) =>
    act(() => sendJson(`/api/pantry/uses/${use.id}`, "DELETE"));

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadFailed title="Pantry" what="pantry" error={error} onRetry={reload} />;

  return (
    <div className="page">
      <PageHead
        title="Pantry"
        sub={`${pluralize(onHandCount, "thing")} on hand, estimated from your receipts and what you've cooked`}
      />
      {error || actionError ? <div className="alert alert-error">{error || actionError}</div> : null}

      {items.length === 0 ? (
        <Card>
          <Empty icon={<BasketIcon />} title="Your pantry is empty">
            <p>Everything on a saved receipt shows up here, with a guess at how much is left.</p>
            <Link href="/scan" className="btn btn-primary">
              Scan a receipt
            </Link>
          </Empty>
        </Card>
      ) : (
        <>
          <div className="stack">
            <div className="spread" style={{ flexWrap: "wrap" }}>
              <div className="search" style={{ flex: "1 1 260px", maxWidth: 420 }}>
                <SearchIcon size={18} />
                <input
                  className="input"
                  placeholder="Search onions, butter, tortillas…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search the pantry"
                />
              </div>
              <div className="row" style={{ flexWrap: "wrap" }}>
                <Segmented
                  label="Show"
                  value={showing}
                  onChange={setShow}
                  options={[
                    { id: "on_hand", label: "On hand" },
                    { id: "all", label: "Everything" }
                  ]}
                />
                <Segmented
                  label="Sort"
                  value={sort}
                  onChange={setSort}
                  options={[
                    { id: "recent", label: "Recent" },
                    { id: "low", label: "Running low" },
                    { id: "often", label: "Most bought" }
                  ]}
                />
              </div>
            </div>
            <div className="chips" role="group" aria-label="Category">
              <button type="button" className="chip" aria-pressed={category === "all"} onClick={() => setCategory("all")}>
                All
              </button>
              {CATEGORIES.filter((c) => counts.has(c.id)).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="chip"
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(category === c.id ? "all" : c.id)}
                >
                  <span className="dot" style={{ background: categoryColor(c.id) }} />
                  {c.label}
                  <span className="faint">{counts.get(c.id)}</span>
                </button>
              ))}
            </div>
          </div>

          <Card>
            {shown.length === 0 ? (
              <p className="muted">
                {showing === "on_hand" ? "Nothing on hand matches. Try “Everything”." : "Nothing matches."}
              </p>
            ) : (
              <div className="list">
                {shown.map((item) => {
                  const last = item.purchases[0];
                  const isOpen = open === item.key;
                  const lastUse = item.uses[0];
                  return (
                    <Fragment key={item.key}>
                      <button
                        type="button"
                        className="list-row"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : item.key)}
                        data-dim={!isOnHand(item)}
                      >
                        <span className="dot" style={{ background: categoryColor(item.category), width: 10, height: 10 }} />
                        <div className="list-main">
                          <div className="list-title" style={{ textTransform: "capitalize" }}>
                            {item.label}
                          </div>
                          <div className="list-sub">
                            {[
                              last.amountText,
                              `${formatUsd(last.priceCents)}`,
                              item.purchases.length > 1
                                ? `bought ${item.purchases.length}×, last ${formatDate(last.boughtAt)}`
                                : `bought ${formatDate(last.boughtAt)}`
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        </div>
                        <AmountLeft item={item} now={now} />
                      </button>
                      {isOpen ? (
                        <div className="pantry-detail stack">
                          <div className="row" style={{ flexWrap: "wrap", gap: 10 }}>
                            <CategoryTag category={item.category} />
                            <span className="muted small">{explain(item)}</span>
                          </div>
                          <div className="row" style={{ flexWrap: "wrap" }}>
                            {isOnHand(item) ? (
                              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => usedUp(item)}>
                                Used it up
                              </button>
                            ) : null}
                            {lastUse ? (
                              <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => undo(lastUse)}>
                                Undo “{describeUse(lastUse)}”
                              </button>
                            ) : null}
                          </div>
                          <div className="table-wrap">
                            <table className="table">
                              <thead>
                                <tr>
                                  <th>Date</th>
                                  <th>What happened</th>
                                  <th>Amount</th>
                                  <th className="num">Price</th>
                                  <th className="num">Per lb</th>
                                </tr>
                              </thead>
                              <tbody>
                                {[
                                  ...item.purchases.map((p) => ({ at: p.boughtAt, p, u: null as PantryUseRecord | null })),
                                  ...item.uses.map((u) => ({ at: u.usedAt, p: null as PantryPurchase | null, u }))
                                ]
                                  .sort((a, b) => b.at.localeCompare(a.at))
                                  .map(({ at, p, u }) => (
                                    <tr key={p?.id ?? u?.id}>
                                      <td>{formatDateLong(at)}</td>
                                      {p ? (
                                        <>
                                          <td>
                                            Bought{" "}
                                            <span className="muted" style={{ fontFamily: "ui-monospace, monospace", fontSize: 12.5 }}>
                                              {p.receiptText}
                                            </span>
                                          </td>
                                          <td>{p.amountText || (p.grams ? `≈${formatAmount(p.grams)}` : "—")}</td>
                                          <td className="num">{formatUsd(p.priceCents)}</td>
                                          <td className="num muted">{perPound(p) ?? "—"}</td>
                                        </>
                                      ) : (
                                        <>
                                          <td>{u!.grams === null ? "Marked used up" : `Cooked ${u!.recipeName ?? "a recipe"}`}</td>
                                          <td>{u!.grams === null ? "all" : `−${formatAmount(u!.grams)}`}</td>
                                          <td className="num" />
                                          <td className="num" />
                                        </>
                                      )}
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}
                    </Fragment>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
