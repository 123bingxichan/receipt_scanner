import { approvedEmails, appUrl, emailConfigured } from "@/lib/auth/config";
import { prisma } from "@/lib/db/client";
import { databaseUrlProblem } from "@/lib/db/url.mjs";
import { storageProblem } from "@/lib/storage";

/**
 * What is missing or wrong in a deployed app's settings, in plain words, for the sign-in page. Names of
 * settings only, never their values. Empty when everything is set.
 */
export async function setupProblems(): Promise<string[]> {
  const problems: string[] = [];
  const has = (name: string) => Boolean(process.env[name]?.trim());

  const database = databaseUrlProblem(process.env.DATABASE_URL, { serverless: Boolean(process.env.VERCEL) });
  if (database) {
    problems.push(database);
  } else {
    try {
      await prisma.rateLimit.count();
    } catch (error) {
      const code = (error as { code?: string }).code;
      problems.push(
        code === "P2021" || code === "P2022"
          ? "The database is missing tables. Deploy again so that its updates run."
          : "The database can't be reached. Check DATABASE_URL and its password, and that the Supabase project isn't paused."
      );
    }
  }
  if ((process.env.AUTH_SECRET?.trim().length ?? 0) < 32) problems.push("AUTH_SECRET is missing or shorter than 32 characters.");
  if (!approvedEmails().size) problems.push("ALLOWED_EMAILS is empty, so nobody can sign in. Put your email address in it.");
  if (emailConfigured() && !appUrl()) problems.push("APP_URL is missing, so password links can't be emailed. Put this site's address in it.");
  const storage = storageProblem();
  if (storage) problems.push(storage);
  if ((process.env.OCR_PROVIDER ?? "mock") === "mock") {
    problems.push("OCR_PROVIDER isn't set to ocr_space, so every scan returns the same sample receipt.");
  } else if (!has("OCR_SPACE_API_KEY")) {
    problems.push("OCR_SPACE_API_KEY is missing, so receipts can't be read.");
  }
  return problems;
}
