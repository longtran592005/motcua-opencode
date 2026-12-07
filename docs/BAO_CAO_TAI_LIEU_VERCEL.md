# Báo cáo tài liệu và công cụ kiểm tra Vercel

## Môi trường

| Mục | Kết quả |
|---|---|
| Nhánh | `main` |
| Tag backup hiện tại | `backup-truoc-sua-lech-migration` |
| Node | `v24.15.0` (`C:\Program Files\nodejs\node.exe`) — không tự cài Node 22 |
| npm | `11.12.1` |
| Docker | PASS: Docker Desktop `29.9.2`, daemon hoạt động |
| Git | Ban đầu nhánh `main`, worktree sạch; hiện chỉ có các tệp được liệt kê bên dưới |
| `postgres_test` | PASS: container `motcua-postgres-test` healthy; dùng riêng các DB tạm có tên `motcua_test_*` |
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
| Test DB tổng | 59 ca | PASS 59/59 trên `motcua_test_shadow` |
| Seed safety | 4 ca | PASS: thiếu cờ, host sai, người dùng thật, host hợp lệ; test CSDL thật dùng DB tạm |
| Migration zero drift | 1 ca | PASS: `No difference detected` |

### Sửa lệch migration chatbot

Không sửa migration đã tồn tại. Sửa schema để khớp tên/type/default/index/FK thực tế;
khai báo `chat_handoff_code_year`; thêm migration
`20261207090000_dong_bo_schema_chatbot` chỉ tạo FK nullable
`chat_handoffs_answered_by_fk` với `NOT VALID`. Dữ liệu cũ không bị quét hoặc xóa;
PostgreSQL vẫn kiểm tra constraint với các ghi mới.

| Chênh lệch trước sửa | Cách xử lý |
|---|---|
| Sai tên unique/index/FK chatbot | Map tên trong schema theo tên trong migration |
| Migration dùng `varchar`, Prisma mặc định `text` | Khai báo đúng `@db.VarChar(...)` |
| `updated_at` có default ở migration | Thêm `@default(now())` trong schema |
| Index `knowledge_documents_deleted_at_idx` có trong DB, thiếu trong schema | Khai báo index trong schema |
| Bảng `chat_handoff_code_year` có trong migration, thiếu model | Thêm model ánh xạ, không đổi DB |
| `answered_by` có relation trong schema, thiếu FK ở migration | Migration mới additive, nullable và `NOT VALID` |

**CHƯA LÀM + lý do:** Không đưa toàn bộ SQL drift ban đầu vào báo cáo. Hai lần
tạo bản sao baseline tạm thất bại (lần 1 thiếu `migration_lock.toml`, lần 2
PowerShell làm hỏng UTF-8 khi xuất schema); theo giới hạn hai lần thử, không chạy
lần thứ ba. Phân loại drift dựa trên nội dung diff đã quan sát; diff sau sửa trả
`No difference detected`.

Kiểm chứng migration:

- Fresh `motcua_test_shadow`: `migrate deploy` áp đủ 11 migration.
- Seed trên DB tạm: 35 users và 77 tài liệu thư viện; `chatbot:ingest --no-embed`
  nạp 77 tài liệu, tạo 345 chunks, không gọi Gemini.
- Mô phỏng nâng cấp từ lịch sử tới `20261105120000`: seed tạo dữ liệu, thêm handoff
  thử trước migration mới; sau deploy, số dòng `users:documents:chunks:handoffs`
  giữ nguyên `35:0:0:1`, FK mới tồn tại và `convalidated=false` như thiết kế.
- `motcua_test` hiện có và CSDL dev không được dùng làm shadow; dev chưa được chạm.
- Các test/build trên đây chạy Node `v24.15.0`; cần chạy lại trên Node 22.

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
- `docs/CHATBOT_HUONG_DAN.md`
- `docs/QUY_TRINH_VAN_HANH.md`
- `docs/THONG_TIN_BAO_CAO.md`
- `docs/BAO_CAO_BAN_DUNG_DUOC.md`
- `backend/src/app.ts`
- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/20261207090000_dong_bo_schema_chatbot/migration.sql`
- `backend/prisma/seed.ts`
- `backend/prisma/seed-safety.ts`
- `backend/tests/vercel/seed-safety.test.ts`
- `scripts/chuoi-ket-noi-libpq.ps1`
- `frontend/.env.example`

Không sửa `frontend/src`, không sửa hoặc xóa migration cũ, không áp migration lên dev.

## Quyết định tự chọn

- Neon làm phương án PostgreSQL khuyến nghị.
- Cloudflare R2 làm phương án kho tệp chính.
- Brevo làm ví dụ SMTP.
- Hobby cron một lần/ngày.
- Giữ sample env trong `.txt` giả, không ghi bí mật thật.

## CHƯA LÀM

- Chạy lại tests trên Node 22.
- Áp migration lên CSDL dev của người dùng (chưa thực hiện; người dùng tự làm).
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
