# StallSync: Vendor Dashboard (prototype)

Single-file, no-build web prototype of the business interface for food vendors at UTM.
Open `index.html` in a browser.

**Demo logins** (password `demo123`): `demo@warungkakros.my` (Warung Kak Ros) or `demo@dapurpakdin.my` (Dapur Pak Din).

## Features
Vendor login, dashboard, order management (5 stages + cancelled), manual payment confirmation and transaction history,
inventory with low-stock alerts, menu management with photo upload and inventory links, sales reports, WhatsApp messaging.

## Stock rule
Ingredients are deducted once when an order is **confirmed**. Cancelling it, or moving it back to Pending, returns the stock. Completing does not deduct again.
A confirmation is blocked if ingredients are short. Menu items show as sold out automatically when an ingredient runs out.

Data is in-memory sample data and resets on reload.
