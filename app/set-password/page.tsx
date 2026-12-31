import type { Metadata } from "next";
import { AuthShell } from "@/components/account/auth-shell";
import { SetPasswordForm } from "@/components/account/set-password-form";
import { MIN_PASSWORD } from "@/lib/auth/config";

export const metadata: Metadata = { title: "Choose a password · Receipt Scan" };
export const dynamic = "force-dynamic";

export default function SetPassword() {
  return (
    <AuthShell title="Choose a password">
      <SetPasswordForm minPassword={MIN_PASSWORD} />
    </AuthShell>
  );
}
