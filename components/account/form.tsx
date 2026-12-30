"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { AlertIcon } from "@/components/icons";

/** A form with one button that shows progress and the reason when it fails. */
export function AuthForm({ action, submit, busyLabel, children, danger = false }: {
  /** Gets the fields by name. Throw an Error to show its message. */
  action: (fields: Record<string, string>) => Promise<void>;
  submit: string;
  busyLabel: string;
  children: ReactNode;
  danger?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([k, v]) => [k, String(v)]));
    setBusy(true);
    setError("");
    try {
      await action(fields);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    // POST, so that if scripts fail to load the browser never puts a password in the address bar.
    <form className="auth-form" method="post" onSubmit={onSubmit}>
      {children}
      {error ? (
        <div className="alert alert-error" role="alert">
          <AlertIcon size={18} /> <span>{error}</span>
        </div>
      ) : null}
      <button type="submit" className={`btn btn-lg auth-submit ${danger ? "btn-danger" : "btn-primary"}`} disabled={busy}>
        {busy ? busyLabel : submit}
      </button>
    </form>
  );
}

export function EmailField() {
  return (
    <label className="well">
      <span className="well-label">Email</span>
      <input name="email" type="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
    </label>
  );
}

export function PasswordField({ name = "password", label = "Password", isNew = false, min }: {
  name?: string;
  label?: string;
  isNew?: boolean;
  min?: number;
}) {
  const [shown, setShown] = useState(false);
  const field = (
    <label className="well">
      <span className="well-label">
        {label}
        <button type="button" className="auth-show" onClick={() => setShown(!shown)} aria-pressed={shown}>
          {shown ? "Hide" : "Show"}
        </button>
      </span>
      <input
        name={name}
        type={shown ? "text" : "password"}
        autoComplete={isNew ? "new-password" : "current-password"}
        minLength={min}
        maxLength={128}
        required
      />
    </label>
  );
  if (!isNew || !min) return field;
  return (
    <div>
      {field}
      <p className="auth-hint">At least {min} characters. Your phone can suggest a strong one.</p>
    </div>
  );
}
