import { randomBytes, randomInt } from "node:crypto";
import { NextRequest } from "next/server";

export const HOST = "receipts.example.com";
export const randomPassword = () => randomBytes(12).toString("base64url");
export const randomEmail = (name = "person") => `${name}-${randomBytes(6).toString("hex")}@example.com`;
export const randomIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

export interface SendOptions {
  body?: unknown;
  cookie?: string;
  ip?: string;
  headers?: Record<string, string>;
}

/** A request as this site's own pages would send it, from an address nothing else in the tests uses. */
export function siteRequest(url: string, method: string, { body, cookie, ip = randomIp(), headers = {} }: SendOptions = {}) {
  const isForm = body instanceof FormData;
  return new NextRequest(`https://${HOST}${url}`, {
    method,
    headers: {
      host: HOST,
      "x-forwarded-for": ip,
      ...(method === "GET" ? {} : { origin: `https://${HOST}` }),
      ...(body !== undefined && !isForm ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...headers
    },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body)
  });
}

export async function auth(path: string, options: SendOptions & { method?: "GET" | "POST" } = {}) {
  const route = await import("@/app/api/auth/[...all]/route");
  const { method = "POST", ...rest } = options;
  const body = method === "POST" ? (rest.body ?? {}) : undefined;
  return route[method](siteRequest(`/api/auth/${path}`, method, { ...rest, body }));
}

/** The cookies a reply sets, ready to send back. */
export function cookiesOf(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => !c.endsWith("="))
    .join("; ");
}

export const params = (id: string) => ({ params: Promise.resolve({ id }) });
