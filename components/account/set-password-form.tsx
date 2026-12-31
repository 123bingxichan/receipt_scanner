"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthForm, PasswordField } from "@/components/account/form";
import { authRequest, leaveTo } from "@/lib/client/auth";

/** Reached from the emailed link, which carries its one-time token after the "#". */
export function SetPasswordForm({ minPassword }: { minPassword: number }) {
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "");
    // Keep the token out of the address bar, history and screenshots.
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  if (token === null) return null;
  if (!token) {
    return (
      <>
        <p className="auth-sub">This page only works from the link in your email.</p>
        <Link href="/forgot-password" className="btn btn-lg btn-primary auth-submit">
          Ask for a new link
        </Link>
      </>
    );
  }
  return (
    <AuthForm
      submit="Save password"
      busyLabel="Saving…"
      action={async ({ password }) => {
        try {
          await authRequest("reset-password", { newPassword: password, token });
        } catch (e) {
          const message = e instanceof Error ? e.message : "";
          throw new Error(/token/i.test(message) ? "This link has expired or was already used. Ask for a new one." : message);
        }
        leaveTo("/sign-in?saved=1");
      }}
    >
      <PasswordField isNew min={minPassword} label="New password" />
    </AuthForm>
  );
}
