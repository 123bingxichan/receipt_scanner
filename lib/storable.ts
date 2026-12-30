import { z } from "zod";

/**
 * What the database can hold. Postgres refuses NUL characters, halves of surrogate pairs and whole numbers
 * over 2^31, so these are turned away where they come in rather than failing where they are saved.
 */
const STORABLE = /^[^\0\ud800-\udfff]*$/u;
const UNSTORABLE = /[\0\ud800-\udfff]/gu;

/** One amount: a million dollars. */
export const MAX_CENTS = 100_000_000;
/** A whole receipt, so that its items can be added up. */
export const MAX_TOTAL_CENTS = 1_000_000_000;
/** One item: ten tonnes. */
export const MAX_GRAMS = 10_000_000;

export const isStorable = (text: string) => STORABLE.test(text);

/** Text that comes from a scan or a file name, where a stray character is no reason to refuse it. */
export const storable = (text: string) => text.replace(UNSTORABLE, "");

/** A number that comes from a scan: an impossible one was misread, so it's treated as not found. */
export const upTo = (max: number, value: number | null | undefined) =>
  value !== null && value !== undefined && Math.abs(value) <= max ? value : null;

/** z.string() for anything that is saved or looked up. */
export const text = () => z.string().regex(STORABLE, "That text has a character in it that can't be saved");
