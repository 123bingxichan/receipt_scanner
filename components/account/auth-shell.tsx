import type { ReactNode } from "react";
import { ReceiptIcon } from "@/components/icons";

/** The centered card that every signed-out page sits in. */
export function AuthShell({ title, sub, children, footer }: { title: string; sub?: ReactNode; children?: ReactNode; footer?: ReactNode }) {
  return (
    <div className="auth-page">
      <div className="brand auth-brand">
        <span className="brand-mark">
          <ReceiptIcon size={17} />
        </span>
        Receipt Scan
      </div>
      <section className="card auth-card">
        <h1 className="auth-title">{title}</h1>
        {sub ? <p className="auth-sub">{sub}</p> : null}
        {children}
      </section>
      {footer ? <div className="auth-footer">{footer}</div> : null}
    </div>
  );
}
