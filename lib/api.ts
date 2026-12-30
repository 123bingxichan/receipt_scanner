import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { type Budget, spend } from "@/lib/auth/limits";
import { withRequestUser } from "@/lib/auth/request-user";
import { isForged } from "@/lib/auth/same-origin";
import { SignInRequiredError } from "@/lib/auth/session";
import { getCurrentUserId } from "@/lib/db/user";
import { isStorable } from "@/lib/storable";

/** Room for the largest photo plus the form around it. Vercel itself refuses anything over about 4.5 MB. */
const MAX_BODY_BYTES = 11 * 1024 * 1024;

function logError(error: unknown) {
  // Prisma errors can embed the query arguments (OCR text), so only log names in production.
  if (process.env.NODE_ENV === "production") {
    console.error("API error:", error instanceof Error ? error.name : "unknown");
  } else {
    console.error(error);
  }
}

/** Map an unexpected error to a JSON response so clients never get an empty 500 body. */
export function apiError(error: unknown): NextResponse {
  if (error instanceof SignInRequiredError) return NextResponse.json({ error: error.message }, { status: 401 });
  logError(error);
  if (error instanceof Prisma.PrismaClientInitializationError) {
    const hint = process.env.NODE_ENV === "production" ? "Try again in a minute." : "Check DATABASE_URL and that Postgres is running.";
    return NextResponse.json({ error: `Database is unavailable. ${hint}` }, { status: 503 });
  }
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/** An id in the address that the database couldn't even look up. */
async function hasImpossibleId(context: unknown): Promise<boolean> {
  const params = await (context as { params?: Promise<Record<string, string | string[]>> } | undefined)?.params;
  return Object.values(params ?? {}).flat().some((id) => !isStorable(id));
}

/**
 * Wrap every API route in this. Before the handler runs it requires a signed-in user (401 otherwise),
 * refuses requests sent by other websites and oversized bodies, and, for routes that spend the owner's
 * OCR or Gemini quota, counts against a `limit`. It also keeps replies out of every cache and turns
 * errors into JSON. tests/security/routes.test.ts fails for a route that isn't wrapped.
 */
export function withApiErrors<A extends unknown[]>(handler: (...args: A) => Promise<Response>, options: { limit?: Budget } = {}) {
  return async (...args: A): Promise<Response> => {
    const response = await handle(handler, args, options).catch(apiError);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
}

async function handle<A extends unknown[]>(
  handler: (...args: A) => Promise<Response>,
  args: A,
  { limit }: { limit?: Budget }
): Promise<Response> {
  const request = args[0] instanceof Request ? args[0] : undefined;
  if (request && isForged(request)) {
    return NextResponse.json({ error: "This request came from another site." }, { status: 403 });
  }
  const userId = await getCurrentUserId(request);
  if (request && Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "File is too large (max 10 MB)." }, { status: 413 });
  }
  if (await hasImpossibleId(args[1])) return NextResponse.json({ error: "Not a valid address" }, { status: 400 });
  if (!limit) return withRequestUser(userId, () => handler(...args));

  const budget = await spend(limit, userId);
  if (budget.refused !== null) {
    return NextResponse.json({ error: budget.refused }, { status: 429, headers: { "Retry-After": String(budget.retryAfter) } });
  }
  const response = await withRequestUser(userId, () => handler(...args));
  // Turned away before anything was spent, such as a file that isn't a photo.
  if (response.status === 400) await budget.refund();
  return response;
}
