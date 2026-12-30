# Receipt Scan

A receipt scanner and personal finance tracker for capturing receipts, extracting purchase data, categorizing spending, and reviewing monthly trends.

## Current MVP (implemented)

- Upload receipt images or capture from mobile camera.
- Server-side OCR (`OCR_PROVIDER=mock` for dev, `ocr_space` for real scans) with parsing into merchant, date, line items, subtotal, tax and total.
- Review and edit extracted merchant/date/line items before saving.
- Track totals, category spend, necessity spend, and merchant trends.
- Search saved ingredient line items.
- Export receipt item data as CSV.
- Inspect raw OCR output for each scan and for saved receipts.

## Run locally

```bash
npm install
cp .env.example .env              # set DATABASE_URL (see Database below), optionally OCR_SPACE_API_KEY
npm run db:generate
npm run db:migrate                # creates the database if missing and applies migrations
npm run dev
```

Open `http://localhost:3000`. With `LOCAL_NO_SIGN_IN="on"` (as in `.env.example`) you don't need to sign in; `npm run dev` accepts connections from this computer only.

**To put it online and on your phone, follow [docs/DEPLOY.md](docs/DEPLOY.md).**

Keep `DATABASE_URL` in `.env`, not `.env.local`: Next.js reads both, but the Prisma CLI only reads `.env`, so a copy in `.env.local` can silently point the app and the migrations at different databases.

## Database

The app needs any PostgreSQL server; it only reads `DATABASE_URL`. Pick one:

- **Local:** install PostgreSQL, or run `docker run -d --name receipt-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16`, then use `postgresql://postgres:postgres@localhost:5432/receipt_scan`.
- **Hosted (Neon, Supabase, Railway, ...):** create a project and paste its connection string into `DATABASE_URL`. Use the direct (non-pooled) connection string for `npm run db:migrate`; pooled endpoints (Neon's `-pooler` host, Supabase's port 6543) can break migrations. Deploys to Vercel handle this for Supabase by themselves.

If the password contains URL-reserved characters, percent-encode them (`#` → `%23`, `@` → `%40`, `/` → `%2F`, `?` → `%3F`). An unencoded `#` truncates the URL and Prisma reports the wrong host.

Receipt images are written to local disk (`.uploads/`) by default, or to a private Supabase Storage bucket with `STORAGE_PROVIDER="supabase"` (always, on Vercel).

## Useful scripts

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run account -- list           # accounts; also new-password and rename. Add --cloud for the live app
npm run cloud:settings            # make, then check, the live app's settings
npm run cloud:copy -- you@example.com   # copy this computer's receipts to your live account
```

## Notes

- Receipts, line items and expenses are stored in Postgres via Prisma. Images are stored through a storage adapter (local disk in `.uploads/` by default).
- API: `POST /api/receipts` (upload + OCR, creates a `NEEDS_REVIEW` receipt), `GET /api/receipts?status=`, `GET|PATCH|DELETE /api/receipts/:id`, `POST /api/receipts/:id/approve` (creates one Expense, idempotent), `GET /api/receipts/:id/image`.
- Every page and API needs a signed-in user (Better Auth, sessions in Postgres), and only addresses in `ALLOWED_EMAILS` can have an account. New API routes must be wrapped in `withApiErrors` and new pages must call `requirePageUser`; `tests/security` fails otherwise. See `docs/SECURITY.md`.
- New tables need `ALTER TABLE "Name" ENABLE ROW LEVEL SECURITY;` in their migration, and a `userId` that cascades on delete if they hold someone's data. Tests check both.
- Tests: `npm test` runs unit and API-route tests with no database. `RUN_DB_TESTS=1 npm test` also runs the Postgres integration tests against `DATABASE_URL` (they create throwaway users and delete them afterwards).
- Unexpected API failures return JSON (`503` when the database is unreachable, `500` otherwise), never an empty body.
- Existing browser `localStorage` receipts (`receipt-scan-v1`) are not migrated.
- See `docs/ROADMAP.md` for remaining work.
