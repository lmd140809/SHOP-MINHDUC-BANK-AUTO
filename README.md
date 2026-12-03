# SHOP MINHDUC + ApiPay MB Bank deposit

This ZIP keeps the existing static shop pages and adds a Node.js/Express + PostgreSQL backend and `wallet.html` for customer registration, login, wallet balance, deposit requests and deposit history.

## Important project behavior
- The public catalog is read from PostgreSQL through `GET /api/products`; public responses never include private delivery URLs.
- Products are paid: purchase requests debit the authenticated user's wallet in a PostgreSQL transaction. Download URLs are returned only after the purchase entitlement is checked server-side.
- Wallet balance is an internal website balance, not a bank account.
- ApiPay keys and webhook secret must stay on the server in `.env`, never in browser JavaScript or GitHub.
- Use ApiPay Sandbox first. Do not test by sending real funds until the full flow has been verified.

## Requirements
- Node.js 20+
- Docker with Compose, or PostgreSQL 14+
- ApiPay account with MB Bank connected, API key, webhook configured.

## Setup
1. Copy `.env.example` to `.env`.
2. Fill `APIPAY_ACCESS_KEY`, `APIPAY_SECRET_KEY`, `APIPAY_WEBHOOK_SECRET`, and `JWT_SECRET`.
3. Start PostgreSQL: `docker compose up -d`
4. Install: `npm install`
5. Initialize DB: `npm run db:init`
6. Get connected bank public IDs: `npm run apipay:banks`
   - This calls `GET https://app.apipay.vn/v1/client/banks` and prints the connected bank records in your server terminal.
   - Put the MB account's `publicId` into `APIPAY_BANK_PUBLIC_ID`.
7. Start: `npm start`
8. Open `http://localhost:3000`; wallet page: `http://localhost:3000/wallet.html`.

## ApiPay Dashboard
- Configure a webhook URL: `https://YOUR_DOMAIN/webhooks/apipay`
- Copy the webhook signing secret into `APIPAY_WEBHOOK_SECRET`.
- The endpoint validates the `ApiPay-Signature` HMAC-SHA256 over the original raw request body.
- The handler processes only `transaction.in` with `type: IN`, ignores `sandbox: true`, checks bank account ID, exact transfer content and exact amount.
- PostgreSQL transaction + unique ledger constraints prevent duplicate wallet credit.

## API endpoints
- `POST /api/auth/register` `{ "email": "...", "password": "10+ chars" }`
- `POST /api/auth/login` `{ "email": "...", "password": "..." }`
- `GET /api/wallet` (Bearer JWT): balance + last 30 deposits
- `POST /api/wallet/deposits` (Bearer JWT) `{ "amount": 100000 }`
- `GET /api/wallet/deposits/:id` (Bearer JWT): deposit status
- `POST /webhooks/apipay`: ApiPay webhook (raw body)

## Production checklist
- Deploy behind HTTPS.
- Use a strong unique PostgreSQL password and JWT secret (32+ random characters).
- Set `NODE_ENV=production` and exact `CORS_ORIGIN`.
- Use PostgreSQL backups, monitoring, rate limiting, and account recovery.
- Add admin auditing and manual reconciliation before relying on customer balances.
- Verify ApiPay's latest webhook settings, retry behavior, quotas and production terms.

## Bật chế độ bán sản phẩm (đã tích hợp)
1. Cấu hình các biến môi trường trong `.env` theo `.env.example`.
2. Cài dependencies: `npm install`.
3. Khởi tạo/cập nhật database và đồng bộ danh mục: `npm run db:init`.
4. Chạy server: `npm start`.
5. Khách tạo tài khoản tại `account.html`, nạp ví tại `wallet.html`, sau đó mua sản phẩm.
6. File chỉ được cấp qua API `/api/products/:id/download` sau khi tài khoản đã mua sản phẩm. Link tải không còn hiển thị công khai trên trang chi tiết.

Giá mặc định trong `src/catalog.js` hiện là 30.000đ/sản phẩm; sửa trường `price` rồi chạy lại `npm run db:init` để đồng bộ.


## Render deployment note (database auto-initialization)
The server now runs the idempotent `database/schema.sql` migration and synchronizes the paid catalog before it starts accepting requests. Keep the Render `Build Command` as `npm install` and `Start Command` as `npm start`. Do not delete or recreate the PostgreSQL database. Ensure `DATABASE_URL` points to the intended Render PostgreSQL database.


## MINHDUC SHOP — Dark Premium refresh
- Added a shared responsive dark/navy/electric-blue design system at `assets/css/premium.css`, a custom SVG favicon, SEO metadata, and host-aware `/robots.txt` + `/sitemap.xml` endpoints (including active product detail URLs).
- Rebuilt the homepage presentation with a designed hero, live catalog/download metrics, API-driven best-seller and newest-product groups, product search/category filters, price sorting and pagination.
- Refreshed the account, product detail, wallet and admin screens without replacing their existing API workflows. Added wallet quick-amount shortcuts that only fill the amount field; they do not mark payments as successful.
- Admin product visibility can now be toggled on/off through the existing protected `PATCH /api/admin/products/:id` route.
- Corrected email format validation and returned the authenticated user's email from the wallet endpoint for the account dashboard.
- Removed the unused browser-side demo catalog/admin token from the legacy `api.js`; the file now contains only a same-origin API helper. Removed the stale localStorage catalog stub from `app.html`.
- Restricted static serving of backend source and database schema paths. The ApiPay webhook route, raw-body parsing, HMAC-SHA256 verification and ledger transaction logic were not changed.

## PRO MAX additions
- APP listing now reads the paid catalog from PostgreSQL (`GET /api/products`) instead of the old browser-only sample store.
- Catalog seeding is insert-only on startup so admin edits to prices, names, links, and active status are not overwritten on every deploy.
- `/admin.html` provides protected dashboard, product management (soft-hide), customer listing and account lock/unlock, purchase orders, deposit records, login activity, and admin audit history.
- Set `ADMIN_EMAILS` to a comma-separated allowlist of exact admin email addresses in Render. No public registration can grant admin access.
- Account page supports password changes. Password changes increment `token_version`, invalidating older login tokens.
- Existing purchased users retain download access even if a product is later hidden from new sales.
- Product listings and purchase API reject prices below 1,000 VND. Admin product delivery URLs must use HTTPS.
- Added login and admin audit tables through additive, re-runnable SQL. Existing users, balances, deposits, wallet ledger, and purchases are not dropped.

## Deploy
1. Back up your Render PostgreSQL database before deploying.
2. Add `ADMIN_EMAILS` in Render Environment with the exact email used for your admin account.
3. Deploy the updated source. Startup runs additive schema initialization before opening the HTTP port.
4. Visit `/admin.html` and sign in with the allowlisted admin account.
5. Verify `/health`, product listing, a test purchase using a test account, and ApiPay Sandbox webhook before production payment testing.

## UX update – customer purchase flow

- Added `guide.html` with a customer walkthrough for registration, wallet top-up, buying, and downloading purchased products.
- Product “Mua ngay” links now open a confirmation dialog that reads the current wallet balance and owned-product list from authenticated APIs.
- The final purchase still uses `POST /api/products/:id/buy`; the server re-checks product availability, ownership, and wallet balance inside a PostgreSQL transaction.
- Purchase attempts for one account are serialized by locking that user's row, while the existing unique `(user_id, product_id)` constraint remains the final duplicate-purchase safeguard.
- Successful purchase continues to use the existing authenticated download endpoint. Purchased products remain available in the account page.
- Wallet status is polled while a deposit is pending; the UI only shows paid status after the existing server-side ApiPay webhook updates the database.

No database schema reset, payment provider replacement, webhook signature change, or environment secret change is included in this UX update.
