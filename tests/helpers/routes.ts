import { readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");

function files(dir: string, name: string): string[] {
  return readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" })
    .map((f) => f.replaceAll("\\", "/"))
    .filter((f) => f === name || f.endsWith(`/${name}`))
    .map((f) => `${dir}/${f}`)
    .sort();
}

/** Every API route and page there is, found on disk, so tests cover ones added later. */
export const routeFiles = () => files("app", "route.ts").concat(files("app", "route.tsx"));
export const pageFiles = () => files("app", "page.tsx").concat(files("app", "page.ts"));

/** "app/api/receipts/[id]/route.ts" -> "/api/receipts/x1" */
export function urlOf(file: string, id = "x1"): string {
  const url = file
    .replace(/^app/, "")
    .replace(/\/(route|page)\.tsx?$/, "")
    .replace(/\/\([^)]+\)/g, "")
    .replace(/\[\[?\.\.\.[^\]]+\]\]?|\[[^\]]+\]/g, id);
  return url || "/";
}

export const importFile = (file: string) => import(/* @vite-ignore */ path.join(root, file)) as Promise<Record<string, unknown>>;
export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
