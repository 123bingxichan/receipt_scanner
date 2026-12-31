import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * A stand-in for Supabase Storage's REST API, answering the way its documentation and library describe.
 * It has never been compared with the real service: that check happens on the first deploy.
 */
export async function fakeSupabase({ secretKey, buckets = {} }: { secretKey: string; buckets?: Record<string, { public: boolean }> }) {
  const objects = new Map<string, { type: string; bytes: Buffer }>();
  const requests: string[] = [];
  const server: Server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const bytes = Buffer.concat(chunks);
    const path = decodeURIComponent(request.url ?? "");
    requests.push(`${request.method} ${path}`);
    const reply = (status: number, body: unknown) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (request.headers.apikey !== secretKey || request.headers.authorization !== `Bearer ${secretKey}`) {
      return reply(403, { statusCode: "403", error: "Unauthorized", message: "Invalid Compact JWS" });
    }
    if (path === "/storage/v1/bucket" && request.method === "POST") {
      const { id, public: isPublic } = JSON.parse(bytes.toString());
      if (buckets[id]) return reply(409, { statusCode: "409", error: "Duplicate" });
      buckets[id] = { public: isPublic };
      return reply(200, { name: id });
    }
    const bucket = path.match(/^\/storage\/v1\/bucket\/([^/]+)$/)?.[1];
    if (bucket) return buckets[bucket] ? reply(200, { id: bucket, ...buckets[bucket] }) : reply(400, { statusCode: "404", error: "Bucket not found" });
    const key = path.match(/^\/storage\/v1\/object\/(.+)$/)?.[1];
    if (!key) return reply(404, {});
    if (request.method === "POST") {
      if (objects.has(key)) return reply(400, { statusCode: "409", error: "Duplicate" });
      objects.set(key, { type: String(request.headers["content-type"]), bytes });
      return reply(200, { Key: key });
    }
    const object = objects.get(key);
    if (!object) return reply(400, { statusCode: "404", error: "not_found", message: "Object not found" });
    if (request.method === "DELETE") {
      objects.delete(key);
      return reply(200, { message: "Successfully deleted" });
    }
    response.writeHead(200, { "Content-Type": object.type });
    response.end(object.bytes);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    buckets,
    objects,
    requests,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}
