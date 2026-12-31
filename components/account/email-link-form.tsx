"use client";

import { useState } from "react";
import { AuthForm, EmailField } from "@/components/account/form";
import { authRequest } from "@/lib/client/auth";

/** Asks for a link by email, to choose a first password or a new one. */
export function EmailLinkForm({ submit }: { submit: string }) {
  const [sentTo, setSentTo] = useState("");
  if (sentTo) {
    return (
      <p className="auth-note" role="status">
        If <strong>{sentTo}</strong> can use this app, a link is on its way there. It works once, for one hour. Check your spam
        folder if it doesn&rsquo;t show up in a few minutes.
      </p>
    );
  }
  return (
    <AuthForm
      submit={submit}
      busyLabel="Sending…"
      action={async ({ email }) => {
        await authRequest("request-password-reset", { email });
        setSentTo(email.trim());
      }}
    >
      <EmailField />
    </AuthForm>
  );
}
