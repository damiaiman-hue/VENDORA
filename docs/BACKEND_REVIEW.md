# Vendora: data, accounts and what is actually persistent

## Preview vs real data
- **Preview (the artifact / `preview/`)**: the "database" is the browser's `localStorage`. Data is saved only in that browser on that device. It is not shared between devices or people, and clearing site data erases it. Demo logins use password `demo1234`.
- **Real persistence**: only when the app is connected to a Supabase project (`supabase/schema.sql`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). Accounts, orders, stock, favourites, notifications and payment proofs are then stored in Postgres/Storage and work across devices.
- The app shows which mode it is in (preview bar, and a note on account/profile pages).

## Accounts
Student and business accounts are separate: one email = one role, enforced by a trigger and RLS. A student cannot open the business portal or order as a business, and the role cannot be changed from the client.

## What was verified
- `supabase/tests/run.sh` runs `schema.sql` and `rules.test.sql` on a **local PostgreSQL 16** with stubbed Supabase auth/storage. All rules pass (stock deduct/return, collection numbers, scheduled pickup validation, notifications, favourites privacy, payment claim vs vendor confirm, role separation, private proof photos) and the schema is safe to re-run.
- The preview UI was driven in a headless browser at phone width (login both roles, wrong-role rejection, scheduled pickup, collection number, notifications, favourites and reorder, confirm dialogs, validation, sales summary, delivery fees, QR, proof photos, no horizontal overflow).

## What was NOT verified
- A hosted Supabase project. The supabase-js code in `src/lib/api.js` has not been run against a live project.
- Notifications are polled every 8 seconds, not pushed.

## Upgrading an existing database
Re-run `supabase/schema.sql` in the SQL editor. It adds collection numbers (existing orders are backfilled), scheduled pickup, notifications, favourites and the `proofs` bucket.

## New in this round
Estimated prep times with optional "pick a pickup time", unique collection number per order, notifications (new order, ready, cancelled, payment, low stock), favourites and order again, month summary and best sellers on the vendor overview, confirm dialogs for cancel/refund, field-level validation, passwords of 8+ characters with a letter and a number.
