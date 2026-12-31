import { headers as nextHeaders } from "next/headers";
import { redirect } from "next/navigation";
import { isApproved, localUserAllowed } from "@/lib/auth/config";
import { getAuth } from "@/lib/auth/server";
import { prisma } from "@/lib/db/client";

export interface SignedInUser {
  id: string;
  email: string;
  /** True for the laptop's own user, who has no password (LOCAL_NO_SIGN_IN). */
  local: boolean;
}

export class SignInRequiredError extends Error {
  constructor() {
    super("Sign in to continue.");
  }
}

/** Who is making this request, or null. Pass the request in API routes; pages can leave it out. */
export async function getSignedInUser(request?: { headers: Headers; url?: string }): Promise<SignedInUser | null> {
  const source = request ?? { headers: new Headers(await nextHeaders()) };
  if (localUserAllowed(source)) {
    const email = process.env.DEFAULT_USER_EMAIL || "local@receipt-scan.dev";
    const user = await prisma.user.upsert({ where: { email }, update: {}, create: { email, name: "Local User" } });
    return { id: user.id, email, local: true };
  }
  // The browser's own call to /api/auth/get-session renews the session, because only it can renew the cookie.
  const session = await getAuth().api.getSession({ headers: source.headers, query: { disableRefresh: true } });
  // Checked on every request, so that taking someone off ALLOWED_EMAILS takes effect at once.
  if (!session || !isApproved(session.user.email)) return null;
  return { id: session.user.id, email: session.user.email, local: false };
}

/** Every page calls this first. Without a signed-in user it goes to the sign-in page, and comes back after. */
export async function requirePageUser(path: string): Promise<SignedInUser> {
  const user = await getSignedInUser();
  if (!user) redirect(path === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(path)}`);
  return user;
}
