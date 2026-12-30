import type { ReactNode } from "react";
import { AlertIcon, CategoryIcon } from "@/components/icons";
import { categoryLabel, formatDate } from "@/lib/format";
import type { ItemCategory } from "@/lib/types";

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1 className="page-title">{title}</h1>
        {sub ? <p className="page-sub">{sub}</p> : null}
      </div>
      {actions ? <div className="row">{actions}</div> : null}
    </header>
  );
}

export function Card({ title, sub, actions, children, className = "" }: {
  title?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {title || actions ? (
        <div className="card-head">
          <div>
            {title ? <h2 className="card-title">{title}</h2> : null}
            {sub ? <p className="card-sub">{sub}</p> : null}
          </div>
          {actions ? <div className="row">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {note ? <div className="stat-note">{note}</div> : null}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, className = "" }: {
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (id: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div className={`seg ${className}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function CategoryTag({ category }: { category: ItemCategory }) {
  return (
    <span className="row small muted" style={{ gap: 6 }}>
      <CategoryIcon category={category} size={16} />
      {categoryLabel(category)}
    </span>
  );
}

/** A receipt's day as a small calendar block: the figure to scan for, with its weekday or month under it. */
export function DayTile({ iso, under = "weekday" }: { iso: string; under?: "weekday" | "month" }) {
  return (
    <span className="day-tile">
      <strong>{formatDate(iso, { day: "numeric" })}</strong>
      {formatDate(iso, under === "month" ? { month: "short" } : { weekday: "short" })}
    </span>
  );
}

export function Stepper({ value, onChange, min = 1, max = 1000, label }: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  label: string;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n) || min));
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} onClick={() => onChange(clamp(value - 1))}>
        −
      </button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
      />
      <button type="button" aria-label={`More ${label.toLowerCase()}`} onClick={() => onChange(clamp(value + 1))}>
        +
      </button>
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon ? <div className="icon-tile">{icon}</div> : null}
      <h3>{title}</h3>
      {children}
    </div>
  );
}

/** A page whose data didn't arrive. Says so, instead of looking as if there were nothing in it. */
export function LoadFailed({ title, what, error, onRetry }: { title: string; what: string; error: string; onRetry: () => void }) {
  return (
    <div className="page">
      <PageHead title={title} />
      <Card>
        <Empty icon={<AlertIcon />} title={`Couldn't load your ${what}`}>
          <p role="alert">{error}</p>
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Try again
          </button>
        </Empty>
      </Card>
    </div>
  );
}

export function Loading() {
  return (
    <div className="empty" aria-live="polite">
      <div className="spinner" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
