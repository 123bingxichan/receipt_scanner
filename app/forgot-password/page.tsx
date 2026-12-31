import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/account/auth-shell";
import { EmailLinkForm } from "@/components/account/email-link-form";
import { signUpMode } from "@/lib/auth/config";

export const metadata: Metadata = { title: "Forgot password · Receipt Scan" };
export const dynamic = "force-dynamic";

export default function ForgotPassword() {
  const footer = <Link href="/sign-in">Back to sign in</Link>;
  if (signUpMode() !== "email") {
    return (
      <AuthShell title="Forgot your password?" sub="Ask the app's owner to set a new one for you." footer={footer}>
        <p className="auth-sub">
          If that&rsquo;s you, you can do it from the computer that has the project. The steps are in docs/DEPLOY.md, under
          &ldquo;Reset a forgotten password&rdquo;.
        </p>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Forgot your password?" sub="We'll email you a link to choose a new one." footer={footer}>
      <EmailLinkForm submit="Email me a link" />
    </AuthShell>
  );
}
