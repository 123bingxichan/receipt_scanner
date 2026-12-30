# Security

What protects people's receipts, and what doesn't. `tests/security` and `tests/integration` check the first list.

## In place

- **Signing in.** Email and password (hashed with scrypt), sessions in the database, cookies that scripts can't read
  and that travel only over https. Only addresses in `ALLOWED_EMAILS` can join or stay signed in, checked on every
  request. Joining also needs an invite code, or a link sent to the address.
- **Every page and API route** needs a signed-in user. Middleware turns away requests without a session, and each
  page and route checks again. A test finds every route file and fails for one that doesn't.
- **Ownership.** Every query is limited to the signed-in person. Someone else's receipt, photo or recipe answers 404.
- **Supabase's Data API** gets nothing: row level security is on for every table with no policies, and the public
  roles have no privileges. Every deploy applies this again (`prisma/lock-down.sql`).
- **Photos** are in a private bucket, reached only by the server, and served only to their owner.
- **Uploads** are identified by content, limited in size and pixels before opening, and redrawn as a new JPEG. That
  drops location data and anything hidden in the file.
- **Limits**, counted in the database: sign-in tries, invite codes, scans and price estimates.
- **The browser** runs only the app's own scripts (content security policy), and other sites can't frame the app or
  send changes to it. The service worker stores one offline page with its fonts, and never receipts.
- **Unsaved review edits** stay in the browser so that a closed page or an expired session doesn't lose them. They are
  removed on saving, signing out, deleting the account, or when someone else signs in on that device.
- **Errors and logs** don't include receipt text, addresses, keys or database details in production.
- **No-sign-in mode** (`LOCAL_NO_SIGN_IN`) can't work in a production build, on Vercel, or on a server that other
  devices can reach.

## Known limits

- The owner, and anyone who gets into the Supabase, Vercel or GitHub account, can see everything. Receipts are not
  encrypted against them.
- With an invite code instead of email, someone holding the code could register an approved address before its owner.
- Twenty wrong passwords pause sign-in for that address for up to 15 minutes, for its owner too. Devices already
  signed in keep working.
- There is no second factor.
- If a session ends by itself, the unsaved edits stay in that browser until the next sign-in. Sign out on a shared
  device.
- Photos go to OCR.space and item text goes to Google Gemini.
- The free Supabase plan has no backups.

## When changing the app

- Wrap API routes in `withApiErrors`. Add `{ limit: ... }` if they use OCR or Gemini.
- Call `requirePageUser` first in every page.
- Limit every query by the signed-in user's ID.
- In the browser, call the API through `lib/client/fetch.ts`. It sends an expired session to sign-in and back again.
- Anything about receipts kept in the browser goes through `lib/client/drafts.ts`, so that signing out removes it.
- Enable row level security in the migration that adds a table.
- Don't trust OCR output without the person's review, and don't log it.
