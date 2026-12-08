# SHOP MINHDUC + ApiPay MB Bank deposit

MINHDUC STORE là cửa hàng sản phẩm số sử dụng frontend HTML/CSS/JavaScript, backend Node.js/Express và PostgreSQL. Hệ thống hiện có tài khoản khách hàng, ví nội bộ, tích hợp ApiPay webhook, danh mục sản phẩm trả phí, đơn mua và cấp quyền tải file sau khi mua.

## Important project behavior
- Danh mục sản phẩm trả phí được đồng bộ từ `src/catalog.js` vào PostgreSQL theo cơ chế insert-only; chỉnh sửa sản phẩm đã có trong admin không bị ghi đè khi khởi động lại.
- Khách cần đăng nhập và có đủ số dư để mua sản phẩm. Backend khóa hàng số dư trong transaction, trừ tiền và tạo đơn mua trong cùng transaction.
- API tải file yêu cầu xác thực và kiểm tra đơn mua tương ứng trước khi trả link HTTPS.
- Số dư ví là số dư nội bộ của website, không phải tài khoản ngân hàng.
- ApiPay keys và webhook secret phải nằm ở `.env` phía máy chủ, không đưa vào JavaScript trình duyệt hoặc GitHub.
- Dùng ApiPay Sandbox trước khi thử giao dịch thật.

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


## Bản vá kiểm tra source (03/12/2026)
- Sửa biểu thức kiểm tra email đăng ký.
- Giữ phiên đăng nhập khi lỗi mạng/lỗi máy chủ tạm thời; chỉ xóa token khi API trả 401.
- Escape dữ liệu tên sản phẩm và giới hạn giao thức ảnh trong trang tài khoản.
- Khóa hàng số dư người dùng trong giao dịch mua để tuần tự hóa các lần nhấn mua đồng thời.
- Webhook chỉ cộng tiền cho đơn nạp đang ở trạng thái `PENDING`; không tự khôi phục đơn `FAILED` hoặc `EXPIRED`.

Cần chạy thử trên môi trường staging với PostgreSQL và cấu hình ApiPay thật trước khi triển khai production.


## Bản vá tài khoản & ví (03/12/2026)
- Trang `account.html` xác nhận đăng nhập bằng API ví trước, sau đó hiển thị hồ sơ; lỗi tải lịch sử mua hàng không còn khiến biểu mẫu đăng nhập xuất hiện lại.
- Chỉ xóa JWT khi API trả HTTP 401 (phiên hết hạn/không hợp lệ); lỗi mạng hoặc lỗi máy chủ tạm thời giữ nguyên phiên.
- Trang `wallet.html` cũng giữ phiên khi lỗi mạng và hiển thị email tài khoản từ API.
- API `GET /api/wallet` trả thêm `email` và đặt `Cache-Control: no-store`.
- Kiểm tra cú pháp Node.js cho toàn bộ file `.js` và các script nội tuyến trong HTML: không có lỗi cú pháp.

Lưu ý: kiểm tra cú pháp không thay thế kiểm thử tích hợp. Cần xác nhận `DATABASE_URL`, `JWT_SECRET`, cấu hình ApiPay và domain triển khai trên hosting; sau deploy hãy thử đăng ký, đăng nhập, tải lại trang, chuyển giữa `account.html` và `wallet.html`, mua sản phẩm và nạp tiền bằng giao dịch kiểm thử.


## Nâng cấp giao diện tài khoản & kiểm soát mua hàng (03/12/2026)
- Thêm avatar tròn nhỏ ở góc trên trên các trang cửa hàng, APP, chi tiết sản phẩm, tài khoản và ví. Avatar hiển thị chữ viết tắt từ email khi phiên đăng nhập hợp lệ; khách chưa đăng nhập thấy biểu tượng tài khoản.
- Nhấn avatar mở trang tài khoản.
- Trang chi tiết giữ người dùng ở luồng mua hàng: khách chưa đăng nhập được chuyển đến trang đăng nhập kèm ID sản phẩm; sau khi đăng nhập thành công sẽ quay lại đúng trang sản phẩm.
- API mua sản phẩm tiếp tục bắt buộc `requireAuth` ở phía máy chủ. Không thể bỏ qua yêu cầu đăng nhập chỉ bằng cách gọi API trực tiếp.
- Đã kiểm tra cú pháp JavaScript backend và script nội tuyến trong các trang HTML: không phát hiện lỗi cú pháp.


## Giao diện Premium — 08/12/2026
- Liên kết `assets/css/premium.css` trên toàn bộ 8 trang HTML: trang chủ, APP, chi tiết, tài khoản, ví, admin, liên hệ và hướng dẫn.
- Đồng bộ nền navy, bề mặt glass, điểm nhấn xanh điện, trạng thái focus và kiểu chữ.
- Chuẩn hóa metadata mô tả, theme color và favicon cho các trang còn thiếu.
- Bỏ giới hạn phóng to trang trên thiết bị di động để hỗ trợ accessibility; giữ responsive layout hiện có.
- Bản nâng cấp này không sửa backend, API, schema SQL, cấu hình thanh toán, dữ liệu sản phẩm hoặc database. Không chạy migration trong bước nâng cấp giao diện.
- Đã kiểm tra cú pháp JavaScript backend và script nội tuyến trong HTML bằng Node.js. Kiểm tra này không thay thế kiểm thử trình duyệt và giao dịch tích hợp trên môi trường staging.
