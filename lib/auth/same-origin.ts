/**
 * Whether a request that changes something was sent by another website (cross-site request forgery).
 * Session cookies are SameSite=Lax, which stops other sites but not other subdomains of the same one,
 * so also check what the browser says about where the request came from.
 */
export function isForged(request: Request): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== (request.headers.get("host") ?? new URL(request.url).host);
  } catch {
    return true;
  }
}
