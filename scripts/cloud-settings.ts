/**
 * npm run cloud:settings
 *
 * First run: writes .env.vercel.local with everything the live app needs, leaving three values to fill in.
 * Later runs: checks those values against Supabase, before anything is deployed. Never prints a secret.
 */
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { approvedEmails } from "@/lib/auth/config";
import { databaseUrlProblem, migrationDatabaseUrl, runtimeDatabaseUrl, supabaseUrlFrom } from "@/lib/db/url.mjs";
import { CLOUD_FILE, localSettings, readSettings } from "./lib/settings";

/** Easy to type on a phone: no letters or digits that look alike. About 59 bits. */
function inviteCode(): string {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join("")).join("-");
}

function create() {
  const local = localSettings();
  const lines = {
    DATABASE_URL: "",
    SUPABASE_SECRET_KEY: "",
    ALLOWED_EMAILS: "",
    AUTH_SECRET: randomBytes(32).toString("base64url"),
    SIGNUP_INVITE_CODE: inviteCode(),
    OCR_PROVIDER: "ocr_space",
    OCR_SPACE_API_KEY: local.OCR_SPACE_API_KEY ?? "",
    GEMINI_API_KEY: local.GEMINI_API_KEY ?? ""
  };
  writeFileSync(CLOUD_FILE, Object.entries(lines).map(([name, value]) => `${name}="${value}"\n`).join(""), { flag: "wx", mode: 0o600 });
  console.log(`\nWrote ${CLOUD_FILE}. Open it and fill in DATABASE_URL, SUPABASE_SECRET_KEY and ALLOWED_EMAILS.`);
  for (const name of ["OCR_SPACE_API_KEY", "GEMINI_API_KEY"] as const) {
    if (!lines[name]) console.log(`${name} wasn't in this computer's .env, so fill that in too.`);
  }
  console.log('Then run "npm run cloud:settings" again to check them.\n');
}

async function check() {
  const settings = readSettings(CLOUD_FILE);
  const problems: string[] = [];
  const url = settings.DATABASE_URL;

  const wrong = databaseUrlProblem(url, { serverless: true });
  if (wrong) {
    problems.push(wrong);
  } else {
    // Both the address the app uses and the one migrations use.
    for (const datasourceUrl of new Set([runtimeDatabaseUrl(url, { serverless: true })!, migrationDatabaseUrl(url, settings.DIRECT_URL)!])) {
      const prisma = new PrismaClient({ datasourceUrl, log: [] });
      const failed = await prisma.$queryRaw`SELECT 1`.then(() => null, (e: Error) => e.message);
      await prisma.$disconnect();
      if (!failed) continue;
      problems.push(
        /authentication|password/i.test(failed)
          ? "DATABASE_URL: Supabase refused the password."
          : /tenant|not found/i.test(failed)
            ? "DATABASE_URL: Supabase doesn't know this project. Copy the address again."
            : `DATABASE_URL: can't connect on port ${new URL(datasourceUrl).port}. Is the project running, and this computer online?`
      );
      break;
    }
  }

  const key = settings.SUPABASE_SECRET_KEY ?? "";
  const project = settings.SUPABASE_URL || supabaseUrlFrom(url);
  if (!key.startsWith("sb_secret_")) problems.push("SUPABASE_SECRET_KEY should start with sb_secret_.");
  else if (project && !wrong) {
    const reply = await fetch(`${project}/storage/v1/bucket`, { headers: { apikey: key, Authorization: `Bearer ${key}` } }).catch(() => null);
    if (!reply) problems.push("SUPABASE_SECRET_KEY: couldn't reach Supabase to check it.");
    else if (!reply.ok) problems.push(`SUPABASE_SECRET_KEY: Supabase refused it (${reply.status}). Is it from the same project as the database?`);
  }

  process.env.ALLOWED_EMAILS = settings.ALLOWED_EMAILS ?? "";
  const emails = [...approvedEmails()];
  if (!emails.length) problems.push("ALLOWED_EMAILS needs at least one email address.");
  // Nobody could sign up with these: a quote pasted from a document, or "you@gmail" without the ".com".
  for (const email of emails.filter((e) => !/^[\w.%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(e))) {
    problems.push(`ALLOWED_EMAILS: ${email} isn't a complete email address. Type it again, with straight quotes around the whole line.`);
  }
  if ((settings.AUTH_SECRET ?? "").length < 32) problems.push("AUTH_SECRET should be at least 32 characters.");
  for (const name of ["SIGNUP_INVITE_CODE", "OCR_SPACE_API_KEY", "GEMINI_API_KEY"]) if (!settings[name]) problems.push(`${name} is empty.`);

  if (problems.length) {
    console.error(`\nNot ready yet:\n${problems.map((p) => `  - ${p}`).join("\n")}\n\nFix ${CLOUD_FILE} and run this again.\n`);
    process.exitCode = 1;
  } else {
    console.log(`\nThese people may create an account: ${emails.join(", ")}`);
    console.log(`\nAll good. Copy everything in ${CLOUD_FILE} and paste it into Vercel's Environment Variables.\n`);
  }
}

if (existsSync(CLOUD_FILE)) await check();
else create();
