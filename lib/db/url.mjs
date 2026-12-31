/**
 * Work out the right database addresses from the one the owner pastes in. Plain JavaScript so that the
 * app (lib/db/client.ts) and the scripts in scripts/ share it.
 *
 * Supabase offers two poolers on one host: port 6543 ("transaction") for apps on serverless hosts, and
 * port 5432 ("session"), which migrations need. Pasting either is enough.
 */

/** @param {string | undefined} raw */
function parse(raw) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return /^postgres(ql)?:$/.test(url.protocol) && url.hostname ? url : null;
  } catch {
    return null;
  }
}

/** @param {URL} url */
const isSupabase = (url) => /\.supabase\.(co|com)$/.test(url.hostname);
/** @param {URL} url */
const isPooler = (url) => /\.pooler\.supabase\.com$/.test(url.hostname);

/**
 * The address the app connects with.
 * @param {string | undefined} raw
 * @param {{ serverless?: boolean }} [options]
 */
export function runtimeDatabaseUrl(raw, { serverless = false } = {}) {
  const url = parse(raw);
  if (!url || !isSupabase(url)) return raw;
  if (isPooler(url) && serverless) url.port = "6543";
  const defaults = {
    // Never send receipts to the database unencrypted.
    sslmode: "require",
    // The transaction pooler can't keep prepared statements between queries.
    ...(isPooler(url) && url.port === "6543" ? { pgbouncer: "true", connection_limit: "5" } : {})
  };
  for (const [name, value] of Object.entries(defaults)) {
    if (!url.searchParams.has(name)) url.searchParams.set(name, value);
  }
  return url.toString();
}

/**
 * The address migrations connect with.
 * @param {string | undefined} raw
 * @param {string | undefined} [direct] an explicit DIRECT_URL wins
 */
export function migrationDatabaseUrl(raw, direct) {
  if (direct) return direct;
  const url = parse(raw);
  if (!url || !isSupabase(url)) return raw;
  if (isPooler(url)) url.port = "5432";
  url.searchParams.delete("pgbouncer");
  url.searchParams.delete("connection_limit");
  if (!url.searchParams.has("sslmode")) url.searchParams.set("sslmode", "require");
  return url.toString();
}

/**
 * The Supabase project's web address, read from the database address (its user is "postgres.<project>").
 * @param {string | undefined} raw
 */
export function supabaseUrlFrom(raw) {
  const url = parse(raw);
  if (!url || !isSupabase(url)) return null;
  const ref = isPooler(url)
    ? decodeURIComponent(url.username).split(".")[1]
    : url.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1];
  return ref && /^[a-z0-9]+$/.test(ref) ? `https://${ref}.supabase.co` : null;
}

/**
 * What is wrong with a pasted address, in words, or null.
 * @param {string | undefined} raw
 * @param {{ serverless?: boolean }} [options]
 */
export function databaseUrlProblem(raw, { serverless = false } = {}) {
  if (!raw) return "DATABASE_URL is missing.";
  if (/\[|\]|YOUR-PASSWORD/i.test(raw.replace(/@\[[0-9a-f:]+\]/i, "@"))) {
    return "DATABASE_URL still has the [YOUR-PASSWORD] placeholder in it. Put your database password there, without the brackets.";
  }
  const url = parse(raw);
  if (!url || raw.includes("#")) {
    return "DATABASE_URL can't be read. It should be one line that starts with postgresql:// and sits between two quotes. If it is, change the database password to one with only letters and numbers.";
  }
  if (serverless && /^db\.[a-z0-9]+\.supabase\.co$/.test(url.hostname)) {
    return "DATABASE_URL is Supabase's direct address, which Vercel can't reach. Use the one labelled \"Transaction pooler\".";
  }
  if (serverless && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) {
    return "DATABASE_URL points at a computer's own database. Use the address from Supabase.";
  }
  return null;
}
