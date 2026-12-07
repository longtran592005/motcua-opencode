# Báo cáo chuẩn bị triển khai Vercel

## Chốt nhánh và sao lưu

- Nhánh làm việc gốc: `chatbot-ai`
- HEAD gốc trước sao lưu: `87332da9e1cf16db3f95f2b870fc7b45ad24447f`
- Nhánh backup: `ban-local-docker`
- Tag backup: `backup-truoc-vercel`
- Nhánh hiện tại: `main`
- Kết quả: `main` đã fast-forward từ `173bde2` lên `012aef7`, sau đó có thay đổi triển khai.
- Tất cả nhánh `main`, `buoc-1-workflow`, `ban-dung-duoc`, `giao-dien-sua`, `chatbot-ai`
  là ancestor của `ban-local-docker`; không có commit riêng sau điểm backup.

## Cảnh báo môi trường

- Node đang chạy: `v24.15.0`; yêu cầu kiểm chứng là `v22`.
- Agent không tự cài/nâng Node. Build và test có thể lệch so với Node 22.
- Docker Desktop daemon không chạy: không thể khởi động `postgres_test`.

## Khảo sát serverless

| Điểm | File/dòng | Vấn đề trên Vercel | Cách xử lý |
|---|---|---|---|
| app.listen | `backend/src/server.ts` | Không dùng trong function | Giữ cho local; thêm `backend/api/index.ts` chỉ export app |
| Bộ đếm giờ | `backend/src/server.ts` | Instance serverless không ổn định | Tắt interval khi `process.env.VERCEL`; cron thay thế |
| Cron | `backend/src/modules/cron.ts` | Tác vụ nền không chạy tự động | Endpoint bearer-token + vercel.json crons |
| Lưu trữ PDF | `backend/src/modules/documents/pdf.ts` | Ổ đĩa chỉ-đọc | Provider local/S3; tệp PDF lưu qua provider |
| Upload knowledge | `backend/src/modules/chatbot/index.ts` | Tệp 10MB/tạm | Dùng `/tmp`; giới hạn theo `MAX_UPLOAD_MB` |
| Trạng thái chatbot | `retrieval.ts`, `orchestrator.ts` | Bộ nhớ instance khác nhau | Nạp/refresh CSDL; cache chỉ tối ưu |
| SSE | `backend/src/modules/chatbot/index.ts` | Proxy có thể buffer | no-cache, no-transform, flushHeaders, X-Accel-Buffering |
| CORS | `backend/src/app.ts` | Frontend cross-origin | Origin từ env; expose Retry-After và idempotency-replayed |
| Express limit | `backend/src/app.ts` | Payload lớn có thể vượt Vercel | Limit động theo `MAX_UPLOAD_MB` |
| PDF/font | `pdf.ts` | Chỉ đọc và thiếu font | Tìm font cục bộ; includeFiles pdfkit/assets |
| Thư viện 77 tệp | `frontend/public/tai-lieu/` | Tệp backend có thể không có đĩa | Phục vụ tĩnh từ frontend |
| Prisma | `backend/prisma/schema.prisma` | Thiếu engine Linux | binaryTargets native + rhel-openssl-3.0.x |
| Localhost | env và frontend | Gây CORS/domain sai | Giữ mặc định local; production từ chối localhost |
| In-memory rate limit | `backend/src/middleware/rateLimit.ts` | Mỗi instance đếm riêng | Giữ như hiện tại; ràng buộc quan trọng vẫn CSDL |

## Kiểm chứng

| Hạng mục | Kết quả |
|---|---|
| Node check | Không PASS: đang v24.15.0 |
| Prisma generate | PASS |
| Backend typecheck | PASS |
| Frontend build mock | PASS |
| Frontend build production mode | PASS |
| Frontend oxlint | PASS, có warnings React hiện có |
| Baseline test:db | FAIL không chạy: PostgreSQL test port 5434 chưa mở |
| Backend test toàn bộ | FAIL không chạy: PostgreSQL test port 5434 chưa mở |
| Docker start postgres_test | FAIL: Docker daemon không sẵn sàng |
| Vercel CLI build | CHƯA CHẠY: CLI đăng nhập/chạy chưa xác minh |
| Smoke/production mô phỏng | CHƯA CHẠY: thiếu CSDL test/S3/SMTP |

Số lượng test gốc không thu thập được do unhandled `ECONNREFUSED` trước collect test.

## Thay đổi chính

- `backend/api/index.ts`: điểm vào Express serverless.
- `backend/vercel.json`: rewrite, region, includeFiles, cron.
- `frontend/vercel.json`: SPA rewrite, security headers, cache assets.
- `backend/src/lib/storage.ts`: local/S3 provider.
- `backend/src/modules/documents/pdf.ts`: PDF lưu qua provider.
- `backend/src/modules/cron.ts`: cron bảo vệ.
- `backend/src/app.ts`: CORS, upload limit, health `/api/v1/health`.
- `backend/src/config/env.ts`: cấu hình Vercel/S3/cron và guard production.
- `frontend/src/components/common/FileUpload.tsx`: giới hạn từ `VITE_MAX_UPLOAD_MB`.
- `docs/TRIEN_KHAI_VERCEL.md`, `docs/BAO_CAO_VERCEL.md`.

Không có migration mới và không sửa migration cũ.

## Cần xử lý ngay

- Khởi động Docker Desktop hoặc dùng PostgreSQL test khác có chữ `test`.
- Chạy migration và test trên CSDL test.
- Tạo S3/R2/Supabase bucket riêng tư và khóa truy cập.
- Tạo tài khoản Neon/S3/SMTP/Vercel.
- Không đưa khóa thật vào Git.

## Quyết định tự chọn

- Chọn S3 provider trừu tượng thay vì phụ thuộc SDK riêng Vercel.
- Chọn 77 biểu mẫu tĩnh trong `frontend/public/tai-lieu/`.
- Chọn cron một lần/ngày theo gói Hobby.
- Chọn giữ Redis/cache/serverless state trong bộ nhớ vì không có dịch vụ ngoài.
- Chọn không tạo migration mới.

## CHƯA LÀM

- Test CSDL và mô phỏng production do Docker/DATABASE_URL test chưa khả dụng.
- Thử Vercel CLI build/deploy.
- Kiểm tra key S3 thật, SMTP thật, Neon thật và Gemini thật.
- Phá thử 2 ca an toàn (đổi tạm cron/JWT rồi chạy test).
- Kiểm tra tải PDF và PDF trích văn bản qua bucket thật.

## Lệnh quay lại

```powershell
git switch main
git checkout backup-truoc-vercel
# hoặc
git switch ban-local-docker
```
