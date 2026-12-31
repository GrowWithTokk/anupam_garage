# Anupam Garage site setup

## 1. Create the Supabase data tables

1. Open the Supabase project that should receive garage enquiries.
2. If the base garage tables are not set up yet, run `database/schema.sql`.
3. In **SQL Editor**, run `database/migrations/002_shop_presence_and_inventory.sql`. This adds the owner-managed shop status, location, and product stock tables. It is safe to rerun. The four sample product rows start with stock `0` intentionally; do not show stock as available until the owner sets the actual quantities.
4. In **Authentication → Users**, create the garage admin account and confirm its email.
5. Copy that user's UUID and add the admin row in SQL Editor:

   ```sql
   insert into public.garage_admin_users (user_id)
   values ('PASTE-THE-AUTH-USER-UUID-HERE');
   ```

   Only add trusted staff accounts. Do not expose a service-role key in the website.

## 2. Connect the website

Open `config.js` and set the project URL and **publishable/anon** key from the same Supabase project:

```js
export const supabaseConfig = {
  url: "https://YOUR-PROJECT.supabase.co",
  anonKey: "YOUR-PUBLISHABLE-OR-ANON-KEY"
};
```

The publishable/anon key is intended for browser use and is not an admin credential. Row-level security in the SQL files under `database/` protects the data. Never put a `service_role` or secret key in this file.

## 3. Run and deploy

To run it locally from PowerShell:

```powershell
cd "C:\Users\Shanu\Desktop\Tokk projects\anupam garage & parts"
python -m http.server 8765
```

Open `http://127.0.0.1:8765/` in your browser. Stop the server with `Ctrl+C`. Opening `index.html` directly as a `file://` URL does not reliably load JavaScript modules. Deploy the static files, `config.js`, and the SQL files to the hosting setup you use.

- Visitor greetings are optional; the site stores a name only when the visitor enters one and submits.
- Service bookings are sent to Supabase and are visible at `admin.html`.
- The owner can set the shop open/closed, add the full address and a directions URL, add products, and maintain stock quantities in `admin.html`.
- Product availability is informational and may change before a customer arrives. Customers purchase parts in person; the site does not accept online parts orders or payments.
- Admin sign-in uses the Supabase Auth email/password account and requires a matching `garage_admin_users` row.

## Set up the shop for customers

1. Sign in at `admin.html`.
2. In **Shop status and location**, enter the actual street address and a Google Maps directions URL. The public page will not invent an address.
3. Set **Shop is open now** and save when the shop opens; clear it and save when the shop closes. The public status refreshes about once a minute.
4. In **Product availability**, set the real stock quantity for each item. Set it to `0` when sold out. Use **Add a product** for another item.
5. On the public homepage, confirm the open/closed label, map directions, prices, and stock. Customers buy parts at the shop; there is no online parts checkout.

If Supabase reports that `garage_shop_settings` or `garage_products` is missing, migration 002 has not been applied to this project yet. Run it in the same project used by `config.js`, then reload the page.

## Before going live

Replace the sample phone number, email, product names/prices/images, and review text in `index.html` with verified business information. After applying migration 002, sign in at `admin.html`, set the actual shop address/Google Maps link, turn the shop open, and enter real stock quantities. Test a service booking and verify that the displayed product stock and shop status match reality.
