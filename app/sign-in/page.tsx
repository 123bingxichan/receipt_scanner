import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/account/auth-shell";
import { SignInForm } from "@/components/account/sign-in-form";
import { AlertIcon } from "@/components/icons";
import { googleConfigured, safeNext, signUpMode } from "@/lib/auth/config";
import { getSignedInUser } from "@/lib/auth/session";
import { setupProblems } from "@/lib/auth/setup";

export const metadata: Metadata = { title: "Sign in · Receipt Scan" };
export const dynamic = "force-dynamic";

export default async function SignIn({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next);

  // A deployed app that isn't fully set up says so here, instead of failing without a word.
  const problems = process.env.NODE_ENV === "production" ? await setupProblems() : [];
  if (problems.length) {
    return (
      <AuthShell title="Almost there" sub="The app is running, but these settings still need fixing in Vercel. Then deploy again.">
        <ul className="auth-problems">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </AuthShell>
    );
  }
  if (await getSignedInUser()) redirect(next);

  const mode = signUpMode();
  return (
    <AuthShell
      title="Sign in"
      footer={
        <>
          {mode === "email" ? <Link href="/forgot-password">Forgot your password?</Link> : null}
          {mode === "closed" ? null : <Link href="/sign-up">Create an account</Link>}
        </>
      }
    >
      {params.saved ? <p className="auth-note" role="status">Password saved. Sign in with it now.</p> : null}
      {params.error ? (
        <div className="alert alert-error" role="alert">
          <AlertIcon size={18} />
          <span>That sign-in didn&rsquo;t go through. This app is only for people its owner has approved.</span>
        </div>
      ) : null}
      <SignInForm next={next} google={googleConfigured()} />
    </AuthShell>
  );
}
