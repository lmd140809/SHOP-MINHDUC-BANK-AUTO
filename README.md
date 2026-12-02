# SHOP MINHDUC + ApiPay MB Bank deposit

This ZIP keeps the existing static shop pages and adds a Node.js/Express + PostgreSQL backend and `wallet.html` for customer registration, login, wallet balance, deposit requests and deposit history.

## Important project behavior
- The existing catalog/detail pages describe products as FREE and link directly to download URLs. This integration adds a separate wallet top-up feature; it does not change product prices, gate downloads, or deduct wallet funds for purchases.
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


## Bán sản phẩm trả phí và tài khoản
- Chạy lại `npm run db:init` sau khi deploy để tạo bảng sản phẩm/đơn mua và cập nhật danh mục. Lệnh này không xóa số dư người dùng.
- Giá khởi tạo hiện là 10.000đ/sản phẩm; sửa `price` trong `src/catalog.js` rồi deploy và chạy lại `npm run db:init` để cập nhật giá.
- Thêm biến `PRODUCT_FILES_JSON` trong Render Environment dưới dạng JSON, ví dụ `{"1":"https://your-private-storage.example/file1","2":"https://your-private-storage.example/file2"}`. Chỉ dùng URL HTTPS do bạn sở hữu/được phép phân phối. Không đặt link tải riêng tư trong HTML hoặc GitHub.
- Trang tài khoản: `/account.html`. Khách nạp ví tại `/wallet.html`, mua sản phẩm từ trang chi tiết, xem/tải đơn đã mua trong Tài khoản.
- Lần đầu bật tính năng, cần chạy `npm run db:init` trên Render Shell hoặc một lần trong môi trường có cùng `DATABASE_URL`.
- Lưu ý: link công khai cũ đã từng có trong các bản GitHub trước có thể vẫn được truy cập trực tiếp; hãy thay bằng link riêng tư mới và thu hồi link cũ nếu cần.
