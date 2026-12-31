/**
 * Look after accounts from this computer:
 *   npm run account -- list
 *   npm run account -- new-password you@example.com     a random password to sign in with once and change
 *   npm run account -- rename old@example.com new@example.com     move everything to another address
 * Add --cloud to work on the live app (.env.vercel.local) instead of this computer's database.
 */
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { normalizeEmail } from "@/lib/auth/config";
import { migrationDatabaseUrl } from "@/lib/db/url.mjs";
import { listAccounts, renameAccount, setPassword } from "@/lib/db/accounts";
import { cloudSettings, localSettings, stop } from "./lib/settings";

const args = process.argv.slice(2);
// Without the "--" in "npm run account -- list --cloud", npm keeps the option for itself and only says so here.
const cloud = args.includes("--cloud") || process.env.npm_config_cloud === "true";
const [command, ...emails] = args.filter((a) => a !== "--cloud");
const settings = cloud ? cloudSettings() : localSettings();
const prisma = new PrismaClient({ datasourceUrl: migrationDatabaseUrl(settings.DATABASE_URL, settings.DIRECT_URL), log: [] });

try {
  if (command === "list") {
    console.table(await listAccounts(prisma));
  } else if (command === "new-password" && emails.length === 1) {
    const password = randomBytes(12).toString("base64url");
    if (!(await setPassword(prisma, normalizeEmail(emails[0]), password))) stop("No account has that address.");
    console.log(`\nNew password: ${password}\nEvery device was signed out. Sign in with it, then change it on the Account page.\n`);
  } else if (command === "rename" && emails.length === 2) {
    const problem = await renameAccount(prisma, normalizeEmail(emails[0]), normalizeEmail(emails[1]));
    if (problem) stop(problem);
    console.log(`\nDone. Set a password with "npm run account -- new-password ${normalizeEmail(emails[1])}${cloud ? " --cloud" : ""}".\n`);
  } else {
    stop("Use: npm run account -- list | new-password <email> | rename <old email> <new email>   (add --cloud for the live app)");
  }
} finally {
  await prisma.$disconnect();
}
