# Roadmap

## Phase 1: Repo and UI Foundation

- Install dependencies.
- Confirm Next.js app boots locally.
- Add base navigation and page shell.
- Add upload page skeleton.

## Phase 2: Persistence

- [x] Configure PostgreSQL.
- [x] Run initial Prisma migration.
- [x] Add Prisma client helper.
- [x] Implement receipt create/list/detail flows.

## Phase 3: Receipt Upload

- Add file upload form.
- Implement local storage adapter.
- Save receipt image metadata.
- Add image preview and receipt detail page.

## Phase 4: OCR

- Implement mock OCR adapter for development.
- Add real OCR provider adapter.
- Persist extracted fields and line items.
- Add review/edit workflow.

## Phase 5: Finance Tracking

- Create expenses from approved receipts.
- Add categories.
- Add monthly dashboard.
- Add CSV export.

## Phase 6: Production Readiness

- ~~Add authentication.~~ Done.
- ~~Add object storage.~~ Done (Supabase Storage).
- Add rate limits and file validation.
- Add integration and e2e tests.
- Add deployment documentation.

## Done since

- Item lookup: each receipt line gets what it really is, its package size and a better category, from Gemini (free key; Google Search only with billing) and the free Open Food Facts database (`lib/items/`).
- Learned categories: a logistic regression per user, refitted from their approved receipts before each scan, starts from the lookup's answer and moves toward how they correct it (`lib/learning/`). `EVALUATE=1 npx vitest run tests/learning/evaluation.test.ts` shows how much it helps.
- Amount guesses: when the receipt shows no size, Gemini guesses how much was bought from the product and price (for example "~20 small tortillas") plus a rough weight. Guesses show with a "~".
- Recipes (`lib/recipes/`, `/recipes`): paste an ingredient list or a CSV of items and amounts. Each line is converted to grams and priced from your own receipts first, otherwise from a typical Berkeley Trader Joe's or Safeway price (Gemini, or a built-in table when Gemini is off). Shows the whole-recipe cost and the cost per serving for any number of servings.
- New front end: dashboard, scan and review, pantry with price history, receipts by month, and recipes. Sidebar on desktop, tab bar on phones, light and dark.
- Pantry (`lib/pantry/`, `/pantry`): an estimate of how much of each item is left. Cooking a recipe ("I made this") takes its amounts out, an item can be marked used up, and food older than it usually keeps counts as gone.
- Dashboard bars per day, week or month, and an average spent per day.

## Queued

- Let a recipe ingredient be matched to a specific purchase by hand when the automatic match is wrong.
- Re-run item lookup on receipts saved before it existed.
