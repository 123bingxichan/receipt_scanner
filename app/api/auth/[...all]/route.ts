import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { isForged } from "@/lib/auth/same-origin";
import { getAuth } from "@/lib/auth/server";

export const runtime = "nodejs";

/** The parts of Better Auth this app uses. Everything else it could do answers 404. */
const GET_PATHS = new Set(["get-session", "callback/google", "error"]);
const POST_PATHS = new Set([
  "sign-in/email",
  "sign-in/social",
  "sign-up/email",
  "sign-out",
  "request-password-reset",
  "reset-password",
  "change-password",
  "revoke-other-sessions",
  "delete-user"
]);

/** These answer after at least this long, so timing doesn't tell which addresses have accounts. */
const SLOW_PATHS = new Set(["sign-in/email", "sign-up/email", "request-password-reset"]);
const SLOW_MS = process.env.NODE_ENV === "test" ? 0 : 800;

/**
 * The one public API: sign-in, sign-up and the rest of Better Auth. It does its own session checks,
 * so it isn't wrapped in withApiErrors like every other route.
 */
async function handle(request: NextRequest): Promise<Response> {
  const path = new URL(request.url).pathname.replace(/^\/api\/auth\//, "");
  const known = request.method === "GET" ? GET_PATHS : POST_PATHS;
  if (!known.has(path)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (/%00/.test(request.url)) return NextResponse.json({ error: "Not a valid address" }, { status: 400 });
  if (isForged(request)) return NextResponse.json({ error: "This request came from another site." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 20_000) return NextResponse.json({ error: "Too large" }, { status: 413 });
  try {
    const [response] = await Promise.all([
      getAuth().handler(request),
      SLOW_PATHS.has(path) ? new Promise((resolve) => setTimeout(resolve, SLOW_MS)) : null
    ]);
    // A refused sign-up is a 400 whatever the reason. lib/auth/server.ts can replace the library's message, not its status.
    const status = path === "sign-up/email" && response.status === 422 ? 400 : response.status;
    const reply = new Response(response.body, { status, headers: response.headers });
    reply.headers.set("Cache-Control", "private, no-store");
    return reply;
  } catch (error) {
    return apiError(error);
  }
}

export { handle as GET, handle as POST };
