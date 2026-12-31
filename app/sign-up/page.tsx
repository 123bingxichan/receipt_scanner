import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/account/auth-shell";
import { EmailLinkForm } from "@/components/account/email-link-form";
import { InviteSignUpForm } from "@/components/account/sign-up-form";
import { MIN_PASSWORD, signUpMode } from "@/lib/auth/config";

export const metadata: Metadata = { title: "Create an account · Receipt Scan" };
export const dynamic = "force-dynamic";

export default function SignUp() {
  const mode = signUpMode();
  const footer = <Link href="/sign-in">I already have an account</Link>;
  if (mode === "email") {
    return (
      <AuthShell title="Create an account" sub="We'll email you a link to choose a password." footer={footer}>
        <EmailLinkForm submit="Email me a link" />
      </AuthShell>
    );
  }
  if (mode === "invite") {
    return (
      <AuthShell title="Create an account" sub="You need an invite code, and an email address the owner has approved." footer={footer}>
        <InviteSignUpForm minPassword={MIN_PASSWORD} />
      </AuthShell>
    );
  }
  return <AuthShell title="Not open for sign-ups" sub="Ask the app's owner to let you in." footer={footer} />;
}
