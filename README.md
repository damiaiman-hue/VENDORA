# Vendora

A food ordering platform for UTM. Two connected sides share one Supabase database:

- **Student site** (`/#/`): browse stalls, view menus, order for pickup, track orders and payment status.
- **Business portal** (`/#/business`): vendors register their business, then manage orders, payments, inventory, menu, reports, profile and settings.

Built with React (Vite) and Supabase (Auth, Postgres with row level security, Storage).

## Set up Supabase

1. Create a project at https://supabase.com.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and run it. This creates the tables, security rules, ordering functions and the `media` image bucket.
3. Open **Authentication > Providers > Email**. For easy testing, turn **Confirm email** off. If you leave it on, new users must click the emailed link before logging in (the app tells them so).
4. Open **Project Settings > API**. Copy the **Project URL** and the **anon public key**.
5. In this folder: `cp .env.example .env.local` and paste both values.
6. `npm install`, then `npm run dev`, and open the printed address.

Never put the `service_role` key in the app. Only the anon key is used; the security rules in `schema.sql` protect the data.

## Test the whole workflow

1. Go to `/#/business/register`. Register "Warung Kak Ros" (name, owner, email, password, phone, WhatsApp, description, UTM location, logo). You land on your dashboard.
2. **Inventory:** add ingredients, for example Rice (kg) and Chicken (pcs).
3. **Menu Management:** add "Nasi Lemak Ayam" with a price, a photo, and ingredients per serving.
4. Click **Logout**, then log in again at `/#/business/login`. Your business, menu and stock are still there.
5. In a private window, go to `/#/signup` and create a student account. Under **Explore Vendors** you will see Warung Kak Ros. Open it, add the dish, choose a pickup time and payment method, and place the order.
6. Back in the vendor dashboard, **Orders** shows the new order within about 8 seconds. Open it and press **Confirm order**. Inventory drops by the recipe amounts.
7. The student's **My Orders** page now shows "Confirmed". The student can tap **I have paid**; the order stays **Unpaid** until the vendor presses **Confirm payment** in Payments.
8. Register a second business and check that each vendor only sees their own orders and stock, and that both appear on the student site.

## Stock rule

Ingredients are deducted once, when an order first becomes Confirmed (or any later stage). Cancelling the order or moving it back to Pending returns the stock. Completing an order does not deduct again. If a confirmation would use more than you have, it is blocked and the missing ingredient is named. Menu items show as sold out automatically when a linked ingredient runs out or is marked unavailable.

## Security model

- Every table has row level security. Vendors can read and write only rows tied to their own business; students can read only their own orders. Students never see inventory.
- Orders, status changes and payments go through database functions (`place_order`, `set_order_status`, `confirm_payment`, ...). Prices and availability are read from the database, and only the owning vendor can mark an order paid.
- Accounts are created by Supabase Auth. A database trigger creates the profile and (for vendors) the business row at sign-up.

## Project layout

```
supabase/schema.sql      tables, RLS policies, functions, storage bucket
src/lib/api.js           every Supabase call (single data layer)
src/lib/                 router, auth context, shared UI, helpers
src/auth/                login, student sign up, business registration
src/customer/            student site pages and cart
src/vendor/              business portal pages
preview/                 browser-only preview build (no Supabase needed)
legacy/                  the first single-file vendor prototype
```

## Preview without Supabase

`preview/build-preview.mjs` bundles the same UI with `preview/api.local.js`, which keeps accounts and orders in the browser's storage and applies the same rules. It is for clicking through the design only; nothing is shared between browsers.

```
NODE_PATH=/path/to/node_modules node preview/build-preview.mjs
```

## Notes

- Payments are tracked, not processed. Vendors confirm money received in their own bank or wallet app.
- WhatsApp buttons open `wa.me` links with a prepared message; the vendor presses send.
- Orders refresh by polling every 8 seconds. Supabase Realtime can replace this later.

## Payment QR and bank details

Business owners open **Payments > QR and bank details** and upload their DuitNow or Touch 'n Go QR and/or add bank account details. Students only see the method they pick at checkout (and again when they tap "I have paid"). Details are stored in `vendors.payment_options` (jsonb); existing databases pick up the column from the `alter table` line in `supabase/schema.sql`.

## Entry page

`/` asks "student or business owner?" and sends people to the matching login. Logged-in students see the stall home page; logged-in business owners go straight to their dashboard.

## Delivery by kolej, time estimates and payment proof

- **Delivery fees per kolej:** Business Profile > Offer delivery. Tick each kolej the stall delivers to and set a fee and rider minutes for it. Students pick their kolej at checkout and pay that fee.
- **Time estimates:** students no longer pick a time. The stall sets its usual preparing time; the estimate is preparing time plus rider minutes, shown as a window (for example 25-35 min) that counts down on My Orders. Once an order is ready, delivery shows "Driver is on the way" and pickup shows "Ready for pickup".
- **Payment proof:** when a student taps "I have paid" they can attach a receipt photo. It is stored in a private `proofs` bucket; only that student and the stall can open it.
- **Upgrading an existing database:** re-run `supabase/schema.sql`. It adds the new columns, replaces `place_order` and `claim_payment`, and creates the `proofs` bucket.
