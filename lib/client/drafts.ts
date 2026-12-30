/**
 * Review edits that aren't saved yet, kept in this browser so that a closed page or an expired session
 * doesn't lose them. They are one person's receipts, so they go when that person signs out, deletes their
 * account, or someone else signs in here.
 */
const PREFIX = "review-draft:";
const OWNER = "review-drafts-owner";

/** Whose receipts this page shows. Signing in or out loads a new page, so it stays the same person throughout. */
let pageOwner: string | null = null;

export const draftKey = (receiptId: string) => `${PREFIX}${receiptId}`;

/** localStorage, for a browser that blocks it. */
export function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function store(key: string, value: string | null) {
  // A page left open after its person signed out, or someone else signed in, must not put their edits back.
  if (value !== null && key.startsWith(PREFIX) && pageOwner && stored(OWNER) !== pageOwner) return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Private mode or full storage: the page still works, it just won't remember.
  }
}

export function forgetDrafts() {
  try {
    for (const key of Object.keys(window.localStorage)) if (key.startsWith(PREFIX)) window.localStorage.removeItem(key);
    window.localStorage.removeItem(OWNER);
  } catch {
    // Nothing was kept, then.
  }
}

/** Call with whoever is signed in. Drops drafts left by anyone else, and keeps this person's own. */
export function claimDrafts(userId: string) {
  pageOwner ??= userId;
  if (stored(OWNER) === userId) return;
  forgetDrafts();
  store(OWNER, userId);
}
