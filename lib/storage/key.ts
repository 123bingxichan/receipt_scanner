import { randomUUID } from "node:crypto";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic"
};

export function extensionFor(mimeType: string): string {
  return EXT[mimeType] ?? "bin";
}

/** Where a new photo goes: a folder per person, and a name nobody can guess. */
export function newKey(userId: string, mimeType: string): string {
  return `${userId}/${randomUUID()}.${extensionFor(mimeType)}`;
}
