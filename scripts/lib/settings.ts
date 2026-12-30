import { existsSync, readFileSync } from "node:fs";

/** The live app's settings, filled in on this computer and pasted into Vercel. Git ignores it. */
export const CLOUD_FILE = ".env.vercel.local";

/** NAME="value" lines of a settings file; empty when there is no such file. */
export function readSettings(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  const settings: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^#]*))/);
    if (match) settings[match[1]] = (match[2] ?? match[3] ?? match[4]).trim();
  }
  return settings;
}

/** This computer's own settings, the way Next.js reads them: .env.local wins. */
export const localSettings = () => ({ ...readSettings(".env"), ...readSettings(".env.local") });

export function cloudSettings(): Record<string, string> {
  const settings = readSettings(CLOUD_FILE);
  if (!Object.keys(settings).length) stop(`There is no ${CLOUD_FILE} yet. Run "npm run cloud:settings" first.`);
  return settings;
}

export function stop(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}
