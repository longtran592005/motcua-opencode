# Báo cáo tài liệu và công cụ kiểm tra Vercel

## Môi trường

| Mục | Kết quả |
|---|---|
| Nhánh | `main` |
| Tag backup | `backup-truoc-tai-lieu-vercel` |
| Node | `v24.15.0` — không tự cài Node 22 |
| npm | `11.12.1` |
| Docker | PASS: Docker Desktop daemon hoạt động |
| `postgres_test` | PASS: `docker compose up -d postgres_test` đã chạy và health; đã dừng sau kiểm tra |
| Vercel CLI | PASS phát hiện CLI `68.6.0`; `whoami` báo Logged out |
| `vercel build` | CHƯA CHẠY: chưa đăng nhập |

## Kiểm chứng mã nguồn

- Phát hiện và sửa rõ ràng: route `/api/v1/health` từng nằm nhầm trong callback route `/health`.
- Sau sửa: route `/api/v1/health` trả HTTP 200, CSDL test `db=true`.
- Backend typecheck: PASS.
- Frontend build: PASS.
- Frontend lint: PASS, chỉ warnings React hiện có.
- Predeploy valid: PASS 15 điều kiện.
- Predeploy CORS "*": FAIL đúng 3 điều kiện.
- Predeploy JWT dev: FAIL đúng khi giá trị dev xuất hiện.
- Tài liệu cross-check: PASS 0 vi phạm.
- Kiểm tra từ xa cục bộ: PASS 8/8: health, CORS đúng/sai, cron không/có token, frontend `/` và `/dang-nhap`, verify giả.

## Test

| Nhóm | Trước/sau | Kết quả |
|---|---|---|
| Test Vercel mới | 9 ca | PASS 9/9 |
| Test DB tổng | 59 ca | 58 PASS, 1 FAIL |
| Migration zero drift | 1 ca | FAIL có diff schema/migration |

Migration diff tìm thấy thay đổi drift ở nhóm chatbot (table/index/foreign-key), không sửa migration cũ.
Đây là rủi ro tồn tại cần người vận hành xem `prisma migrate diff/status` trước migration production.

## Phá thử

| Phá thử | Kết quả |
|---|---|
| Gỡ kiểm tra token cron | Test thiếu token đổi 404 → 200, test chuyển đỏ |
| Gỡ kiểm tra JWT mặc định production | Predeploy JWT dev chuyển đỏ và app guard đã được hoàn nguyên |

Mọi thay đổi phá thử đã hoàn nguyên.

## Tài liệu đã xác minh

- Express on Vercel: Express có thể export handler, cron gọi route và `CRON_SECRET`.
- Vercel duration: tài liệu công bố Hobby có giới hạn function; tài liệu phải đối chiếu trang Limit trực tiếp.
- Neon: integration inject `DATABASE_URL`, `DATABASE_URL_UNPOOLED` và `PG*`; direct URL dùng migration/restore.
- Neon pool: pooled dùng PgBouncer, direct dùng migration/backup.
- Cloudflare R2: endpoint `https://<account-id>.r2.cloudflarestorage.com`, API token Object Read & Write hạn bucket.
- Gói, cron và giới hạn: ghi ngày kiểm tra tài liệu là 7/12/2026; phải xem trang chính khi triển khai vì giới hạn có thể đổi.

## CHƯA XÁC MINH

- Neon trực tiếp tại tài khoản người dùng.
- Marketplace Neon trong tài khoản Vercel.
- Gói R2/Brevo/Gemini realtime tại tài khoản người dùng.
- Brevo gửi OTP thật.
- Gemini 429/404 tên model thật.
- Chữ ký PDF/font trên Vercel.
- `vercel build` và `vercel deploy`.
- DNS miền riêng.
- Vercel Deployment Protection trên project thật.

## File tạo/sửa

- `scripts/tao-khoa-bi-mat.ps1`
- `backend/scripts/predeploy-check.ts`
- `backend/package.json`
- `backend/tests/vercel/predeploy.test.ts`
- `scripts/kiem-tra-tu-xa.ps1`
- `scripts/kiem-tra-tai-lieu.mjs`
- `docs/mau-env-vercel-backend.txt`
- `docs/TRIEN_KHAI_VERCEL.md`
- `docs/TRIEN_KHAI_VERCEL_BAN_NGAN.md`
- `docs/QUYET_DINH.md`
- `docs/CHAY_THU.md`
- `backend/src/app.ts`

Không sửa `frontend/src`, không sửa migration cũ.

## Quyết định tự chọn

- Neon làm phương án PostgreSQL khuyến nghị.
- Cloudflare R2 làm phương án kho tệp chính.
- Brevo làm ví dụ SMTP.
- Hobby cron một lần/ngày.
- Giữ sample env trong `.txt` giả, không ghi bí mật thật.

## CHƯA LÀM

- Đăng nhập Vercel/Neon/R2/Brevo/Gemini.
- Push GitHub.
- Deploy production.
- Nạp CSDL production.
- Gửi OTP/S3/PDF thật.

## Việc người dùng tự làm

1. Tạo tài khoản Neon/R2/Brevo/Gemini.
2. Chạy script khóa bí mật.
3. Chạy `predeploy:check`.
4. Push GitHub tự thực hiện.
5. Tạo hai Vercel project.
6. Điền biến môi trường.
7. Redeploy backend/frontend.
8. Chạy `kiem-tra-tu-xa.ps1`.
