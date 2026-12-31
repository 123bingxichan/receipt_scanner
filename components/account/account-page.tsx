"use client";

import { AuthForm, PasswordField } from "@/components/account/form";
import { SignOutButton } from "@/components/account/sign-out-button";
import { InstallHelp } from "@/components/install/install-help";
import { DownloadIcon } from "@/components/icons";
import { Card, PageHead } from "@/components/ui";
import { authRequest, leaveTo } from "@/lib/client/auth";
import { useState } from "react";

export function AccountPage({ email, local, minPassword, scansPerDay }: {
  email: string;
  local: boolean;
  minPassword: number;
  scansPerDay: number;
}) {
  return (
    <div className="page account-page">
      <PageHead
        title="Account"
        sub={local ? "Using this computer's local account. No sign-in needed here." : email}
        actions={local ? null : <SignOutButton />}
      />

      <Card title="Put it on your phone" sub="It opens full screen, like any other app.">
        <InstallHelp />
      </Card>

      {local ? null : <PasswordCard minPassword={minPassword} />}

      <Card title="Your data" sub={`Other accounts can’t see your receipts. You can scan up to ${scansPerDay} a day.`}>
        <a className="btn" href="/api/account/export" download>
          <DownloadIcon size={18} /> Download my data
        </a>
      </Card>

      {local ? null : <DeleteCard />}
    </div>
  );
}

function PasswordCard({ minPassword }: { minPassword: number }) {
  const [done, setDone] = useState("");
  return (
    <Card title="Password and devices">
      {done ? (
        <p className="auth-note" role="status">
          {done}
        </p>
      ) : null}
      <details className="account-details">
        <summary>Change password</summary>
        <AuthForm
          // Starts over once it has worked, so the passwords don't stay on the page.
          key={done}
          submit="Change password"
          busyLabel="Saving…"
          action={async ({ currentPassword, newPassword }) => {
            await authRequest("change-password", { currentPassword, newPassword, revokeOtherSessions: true });
            setDone("Password changed. Your other devices are signed out.");
          }}
        >
          <PasswordField name="currentPassword" label="Current password" />
          <PasswordField name="newPassword" label="New password" isNew min={minPassword} />
        </AuthForm>
      </details>
      <details className="account-details">
        <summary>Lost a phone or left yourself signed in somewhere?</summary>
        <AuthForm
          submit="Sign out my other devices"
          busyLabel="Signing out…"
          action={async () => {
            await authRequest("revoke-other-sessions");
            setDone("Your other devices are signed out.");
          }}
        >
          <p className="muted small">This device stays signed in.</p>
        </AuthForm>
      </details>
    </Card>
  );
}

function DeleteCard() {
  return (
    <Card title="Delete account">
      <details className="account-details">
        <summary>Delete my account and everything in it</summary>
        <AuthForm
          danger
          submit="Delete everything"
          busyLabel="Deleting…"
          action={async ({ password }) => {
            if (!window.confirm("Delete your account, receipts, photos, recipes and pantry? This can't be undone.")) return;
            await authRequest("delete-user", { password });
            leaveTo("/sign-in");
          }}
        >
          <p className="muted small">Your receipts, photos, recipes and pantry are erased right away. Download your data first if you want a copy.</p>
          <PasswordField />
        </AuthForm>
      </details>
    </Card>
  );
}
