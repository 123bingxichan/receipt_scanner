// What Vercel runs to build the app (it prefers the "vercel-build" script in package.json over "build").
// For the live site it first brings the database up to date, then closes Supabase's Data API again so
// that new tables are covered too. Migrations here only add things, so the version still running keeps working.
import { spawnSync } from "node:child_process";
import { databaseUrlProblem, migrationDatabaseUrl } from "../lib/db/url.mjs";

function run(command, env = {}) {
  console.log(`> ${command}`);
  const { status } = spawnSync(command, { stdio: "inherit", shell: true, env: { ...process.env, ...env } });
  if (status !== 0) process.exit(status ?? 1);
}

run("npx prisma generate");

if (process.env.VERCEL_ENV === "production") {
  const direct = process.env.DIRECT_URL?.trim();
  const url = process.env.DATABASE_URL?.trim();
  const problem = databaseUrlProblem(direct || url, { serverless: true });
  if (problem) {
    console.error(`\nThe app can't be built yet: ${problem}\nFix it in Vercel under Settings > Environment Variables, then redeploy.\n`);
    process.exit(1);
  }
  const env = { DATABASE_URL: migrationDatabaseUrl(url, direct) };
  run("npx prisma migrate deploy", env);
  run("npx prisma db execute --schema prisma/schema.prisma --file prisma/lock-down.sql", env);
} else {
  console.log("Not the live site, so the database is left alone.");
}

run("npx next build");
