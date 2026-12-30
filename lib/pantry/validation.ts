import { z } from "zod";
import { text } from "@/lib/storable";

/**
 * When something was used, as local clock time marked UTC (the way receipt times are stored), sent by the
 * browser. Anything more than a day off the server's clock is ignored.
 */
export const usedAtInput = z
  .string()
  .datetime()
  .optional()
  .transform((value) => {
    const now = Date.now();
    const t = value ? Date.parse(value) : NaN;
    return new Date(Number.isFinite(t) && Math.abs(t - now) <= 86_400_000 ? t : now);
  });

export const usedUpInput = z.object({
  productKey: text().trim().min(1).max(300),
  usedAt: usedAtInput
});

export const cookInput = z.object({ usedAt: usedAtInput });
