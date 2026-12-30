import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";

export interface LimitResult {
  allowed: boolean;
  /** Seconds until it is worth trying again. */
  retryAfter: number;
}

const DAY = 86_400;

/** Tests run without a database; in production the limits can't be switched off. */
const limitsOff = () => process.env.NODE_ENV !== "production" && process.env.RATE_LIMITS === "off";

/** Keys hold email and IP addresses, so store only their hash, after a readable prefix. */
const storedKey = (key: string) => `${key.split(":")[0]}:${createHash("sha256").update(key).digest("base64url")}`;

/**
 * Count one use of `key` and say whether it is within `max` per `windowSeconds`. One SQL statement, so
 * simultaneous requests on different servers can't slip past the limit between a read and a write.
 */
export async function consume(key: string, max: number, windowSeconds: number): Promise<LimitResult> {
  if (limitsOff()) return { allowed: true, retryAfter: 0 };
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);
  // Prisma keeps times as UTC. Raw SQL has to say so, or a database set to another time zone shifts them by hours.
  const utc = (time: Date) => Prisma.sql`(${time}::timestamptz AT TIME ZONE 'UTC')`;
  const [row] = await prisma.$queryRaw<Array<{ count: number; resetAt: Date }>>`
    INSERT INTO "RateLimit" AS r ("key", "count", "resetAt") VALUES (${storedKey(key)}, 1, ${utc(resetAt)})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN r."resetAt" <= ${utc(now)} THEN 1 ELSE r."count" + 1 END,
      "resetAt" = CASE WHEN r."resetAt" <= ${utc(now)} THEN ${utc(resetAt)} ELSE r."resetAt" END
    RETURNING "count", "resetAt"`;
  if (Math.random() < 0.01) await forgetExpired(now);
  return {
    allowed: row.count <= max,
    retryAfter: Math.max(1, Math.ceil((row.resetAt.getTime() - now.getTime()) / 1000))
  };
}

/** Whether `key` is already over `max`, without counting this look. */
export async function isOver(key: string, max: number): Promise<LimitResult> {
  if (limitsOff()) return { allowed: true, retryAfter: 0 };
  const row = await prisma.rateLimit.findUnique({ where: { key: storedKey(key) } });
  const left = row ? (row.resetAt.getTime() - Date.now()) / 1000 : 0;
  return { allowed: !row || left <= 0 || row.count < max, retryAfter: Math.max(1, Math.ceil(left)) };
}

/** Forget the count, for example of failed sign-ins once one succeeds. */
export async function clearLimit(key: string): Promise<void> {
  if (limitsOff()) return;
  await prisma.rateLimit.deleteMany({ where: { key: storedKey(key) } });
}

/** Give back a use that turned out to cost nothing. */
async function giveBack(key: string): Promise<void> {
  await prisma.rateLimit.updateMany({ where: { key: storedKey(key), count: { gt: 0 } }, data: { count: { decrement: 1 } } });
}

/** Old counters, sessions and links have no further use; clear them out now and then. */
async function forgetExpired(now: Date): Promise<void> {
  await prisma.$transaction([
    prisma.rateLimit.deleteMany({ where: { resetAt: { lt: now } } }),
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.verification.deleteMany({ where: { expiresAt: { lt: now } } })
  ]);
}

const setting = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

/** Things that spend the owner's OCR and Gemini keys, and how many each person and the whole app may do. */
const BUDGETS = {
  scan: {
    perMinute: 6,
    perDay: () => setting("SCANS_PER_DAY", 40),
    everyonePerDay: () => setting("SCANS_PER_DAY_TOTAL", 150),
    message: "You've reached today's limit for scanning receipts."
  },
  estimate: {
    perMinute: 15,
    perDay: () => setting("ESTIMATES_PER_DAY", 100),
    everyonePerDay: () => setting("ESTIMATES_PER_DAY_TOTAL", 400),
    message: "You've reached today's limit for pricing recipes."
  }
} as const;

export type Budget = keyof typeof BUDGETS;

/** Count one scan or estimate. Returns why it is refused, or a function to call if it cost nothing after all. */
export async function spend(
  budget: Budget,
  userId: string
): Promise<{ refused: string; retryAfter: number } | { refused: null; refund: () => Promise<void> }> {
  if (limitsOff()) return { refused: null, refund: async () => undefined };
  const { perMinute, perDay, everyonePerDay, message } = BUDGETS[budget];

  const minute = await consume(`${budget}-minute:${userId}`, perMinute, 60);
  if (!minute.allowed) return { refused: "That's a lot at once. Wait a minute, then try again.", retryAfter: minute.retryAfter };

  const mine = `${budget}-day:${userId}`;
  const day = await consume(mine, perDay(), DAY);
  if (!day.allowed) return { refused: `${message} It resets ${when(day.retryAfter)}.`, retryAfter: day.retryAfter };

  const everyone = `${budget}-day-all:everyone`;
  const all = await consume(everyone, everyonePerDay(), DAY);
  if (!all.allowed) {
    await giveBack(mine);
    return { refused: `The app has reached its limit for today. It resets ${when(all.retryAfter)}.`, retryAfter: all.retryAfter };
  }
  return {
    refused: null,
    refund: async () => {
      await giveBack(mine);
      await giveBack(everyone);
    }
  };
}

function when(seconds: number): string {
  const hours = Math.ceil(seconds / 3600);
  return hours <= 1 ? "within the hour" : `in about ${hours} hours`;
}

export const scansPerDay = () => BUDGETS.scan.perDay();
