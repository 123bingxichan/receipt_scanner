import { requestUserId } from "@/lib/auth/request-user";
import { getSignedInUser, SignInRequiredError } from "@/lib/auth/session";

/**
 * The signed-in user's id, which every query filters by. In API routes, withApiErrors (lib/api.ts) has
 * already looked it up; elsewhere this reads the session. Throws when nobody is signed in.
 */
export async function getCurrentUserId(request?: Request): Promise<string> {
  const known = requestUserId();
  if (known) return known;
  const user = await getSignedInUser(request);
  if (!user) throw new SignInRequiredError();
  return user.id;
}
