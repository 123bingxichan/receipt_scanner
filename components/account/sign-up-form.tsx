"use client";

import { AuthForm, EmailField, PasswordField } from "@/components/account/form";
import { authRequest, leaveTo } from "@/lib/client/auth";

/** For apps without an email provider: the owner's invite code stands in for a verification email. */
export function InviteSignUpForm({ minPassword }: { minPassword: number }) {
  return (
    <AuthForm
      submit="Create account"
      busyLabel="Creating…"
      action={async ({ email, password, inviteCode }) => {
        await authRequest("sign-up/email", { email, password, inviteCode, name: "" });
        leaveTo("/");
      }}
    >
      <EmailField />
      <PasswordField isNew min={minPassword} />
      <label className="field">
        Invite code
        <input className="input" name="inviteCode" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
      </label>
    </AuthForm>
  );
}
