"use client";

import { AuthForm, EmailField, PasswordField } from "@/components/account/form";
import { authRequest, leaveTo } from "@/lib/client/auth";
import { apiFetch } from "@/lib/client/fetch";

export function SignInForm({ next, google }: { next: string; google: boolean }) {
  return (
    <>
      <AuthForm
        submit="Sign in"
        busyLabel="Signing in…"
        action={async ({ email, password }) => {
          try {
            await authRequest("sign-in/email", { email, password });
          } catch (e) {
            const message = e instanceof Error ? e.message : "";
            throw new Error(/invalid (email|password)/i.test(message) ? "That email and password don't match." : message);
          }
          leaveTo(next);
        }}
      >
        <EmailField />
        <PasswordField />
      </AuthForm>
      {google ? <GoogleButton next={next} /> : null}
    </>
  );
}

function GoogleButton({ next }: { next: string }) {
  return (
    <>
      <div className="auth-or">or</div>
      <button
        type="button"
        className="btn btn-lg auth-submit"
        onClick={async () => {
          const response = await apiFetch("/api/auth/sign-in/social", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ provider: "google", callbackURL: next, errorCallbackURL: "/sign-in" })
          }).catch(() => null);
          const { url } = ((await response?.json().catch(() => null)) ?? {}) as { url?: string };
          leaveTo(url?.startsWith("https://accounts.google.com/") ? url : "/sign-in?error=google");
        }}
      >
        Continue with Google
      </button>
    </>
  );
}
