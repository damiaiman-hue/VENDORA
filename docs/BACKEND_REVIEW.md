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

## Payments, finances and setup guide (latest round)
- Payment statuses: Awaiting payment, Receipt submitted, Verified, Rejected. The vendor reviews a receipt and either verifies or rejects it with a reason. The student sees the reason and can submit again. Only the vendor can verify (`confirm_payment`) or reject (`reject_payment`).
- Reports has a Financial overview: total sales, payments received, outstanding, ingredient cost and estimated profit. All figures are calculated from the orders, menu recipes and the new "cost per unit" field in Inventory. Ingredient cost is an estimate from recipes, not a bank figure.
- Overview has a setup guide whose ticks are calculated from the real profile, inventory and menu. Hiding it is remembered only in that browser.
- Upgrade: re-run `supabase/schema.sql` (adds `rejected` payment status, `payment_reject_reason`, `inventory_items.unit_cost`, `reject_payment`). `supabase/tests/run.sh` covers reject and resubmit.

## "permission denied for table profiles"
New Supabase projects do not grant the browser roles access to new tables automatically. `schema.sql` now ends with explicit GRANT statements (Row Level Security still limits every row). The local tests now run without any automatic grants, so they catch this. If you set up your database before this fix, run the final "Table permissions" block of `schema.sql` in the SQL editor once.

## Customers, business owners and receipts (latest round)
- The first page says "I'm a customer". Customer and business accounts are fully separate: one email is one account type (Supabase allows one auth user per email), so a business owner who wants to order food registers a customer account with a different email, and the other way round. Logging in on the wrong side is refused with a message saying so. Nobody can change their own `role`. The old `enable_customer_access()` function is dropped by the schema.
- Delivery: for a delivery order the business must attach a photo of where the food was left (`set_delivery_photo`) before the order can be marked Completed (shown as Delivered). The customer gets a notification and sees the photo on their order. The photo is stored in the private `proofs` bucket; only the customer and the owning business can read it.
- After placing an online-payment order, the customer is taken to My Orders with a payment popup (vendor QR/bank details, receipt upload). Registration and password change need the password twice and have a Show/Hide button.
- Kolej delivery settings: the minutes value is the time to get to that college. The separate "time estimates" guide step was removed.
- A photo of the payment receipt is required to submit a payment (`claim_payment` refuses without one). The business sees it on the order and in Payments.
- Before an order is marked ready, the business is asked to verify that the payment has gone through. The free status dropdown in the order window was removed; use the main button, or Cancel order.
- Setup guide: payment QR step can add Touch 'n Go and bank details, delivery yes/no, time estimates, and "go back to the guide?" after each finished step. Which steps were skipped (pickup only) is remembered in that browser only.
- Upgrade: run the whole `supabase/schema.sql` again in the SQL editor (safe to repeat).
