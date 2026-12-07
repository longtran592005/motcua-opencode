# Triển khai Cổng Một cửa lên Vercel

Tài liệu dành cho người vận hành không chuyên kỹ thuật. Agent không đăng nhập tài khoản dịch vụ.

## 1. Tài khoản cần chuẩn bị

- GitHub, Vercel, Neon hoặc PostgreSQL PostgreSQL bên ngoài.
- Cloudflare R2, Supabase Storage hoặc AWS S3.
- Dịch vụ SMTP: Brevo hoặc SMTP tương thích.
- Google AI Studio nếu bật Gemini.

## 2. Chuẩn bị CSDL

1. Tạo database Neon mới.
2. Lưu hai chuỗi: trực tiếp cho máy người dùng, pooler cho Vercel.
3. Chuỗi pooler thêm `?sslmode=require&pgbouncer=true&connection_limit=1`.
4. Sao lưu CSDL trước khi migration bằng URL libpq đã lọc từ URL Prisma:

   ```powershell
   $env:DATABASE_URL='postgresql://USER:PASSWORD@DIRECT_HOST/motcua?sslmode=require&schema=public'
   $libpqUrl = & .\scripts\chuoi-ket-noi-libpq.ps1 -Url $env:DATABASE_URL -ChoPhepHienMatKhau
   psql "$libpqUrl" -c "SELECT 1"
   pg_dump -Fc "$libpqUrl" -f .\motcua-before-migrate.dump
   ```

5. Chạy:
   ```powershell
   Set-Location .\backend
   npm ci
   npx prisma generate
   npx prisma migrate deploy
   ```

   `schema=`, `pgbouncer=` và `connection_limit=` là tham số Prisma, không phải
   tham số libpq; helper loại chúng khỏi URL trước khi dùng `pg_dump`/`psql`.

Không chạy migration trong lúc build Vercel.

## 3. Tạo bucket riêng tư

Tạo bucket S3/R2 mới, khóa truy cập chỉ cho bucket đó. Ghi lại tên biến, không ghi khóa thật vào Git:

`STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`,
`S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`.

Tệp luôn tải qua liên kết ký 5 phút của ứng dụng.

## 4. Triển khai project Vercel đa dịch vụ

1. Vercel → Add New → Project → Import repository một lần.
2. Giữ Root Directory tại thư mục gốc để dùng `vercel.json`.
3. File này khai báo dịch vụ `backend` (Express, `backend`) và `frontend`
   (Vite, `frontend`).
4. Điền biến backend/frontend từ `.env.example` vào môi trường Production của
   project; chỉ dùng chuỗi pooler cho `DATABASE_URL`.
5. Gán một domain cho project. Rewrite công khai `/api/*` đến backend và `/*`
   đến frontend; API giữ prefix `/api/v1`.
6. Đặt các biến frontend (nhóm chatbot là `chat`; nếu thiếu nhóm nào, nhóm đó
   tiếp tục chạy mock dù `VITE_USE_MOCK=false`):

   ```text
   VITE_USE_MOCK=false
   VITE_REAL_SERVICES=auth,applications,approvals,otp,delegations,documents,templates,verify,notifications,audit,library,chat,requesttypes,workflows,admin,catalog
   VITE_API_URL=/api/v1
   VITE_MAX_UPLOAD_MB=4
   ```
7. Đặt `CORS_ORIGINS` và `PUBLIC_DOMAIN` theo origin của domain này,
   `STORAGE_DRIVER=s3`, `MAX_UPLOAD_MB=4`, `CRON_SECRET=<chuỗi ngẫu nhiên>` và
   `NODE_ENV=production`; Redeploy project sau khi đổi biến.

Không cần service binding: frontend gọi API công khai cùng origin, backend hiện
chỉ gọi database, SMTP, storage và Gemini bên ngoài. Chạy `vercel dev` từ thư
mục gốc để kiểm tra các dịch vụ cùng router.

## 7. Nạp dữ liệu

Nạp dữ liệu demo chỉ trên CSDL mới, dành riêng cho trình diễn. Trên PowerShell,
seed từ xa yêu cầu host khớp URL, từ chối CSDL có người dùng thật và không chạy
khi `NODE_ENV=production`:

```powershell
$env:DATABASE_URL='postgresql://USER:PASSWORD@DIRECT_HOST/motcua-demo-db?sslmode=require&schema=public'
$env:NODE_ENV='development'
Set-Location .\backend
npm run seed -- --xac-nhan-tu-xa=DIRECT_HOST
```

Nạp tri thức:

```powershell
npm run chatbot:ingest -- --no-embed
```

`--no-embed` chạy chế độ từ khóa, không gọi API Gemini.

## 8. Kiểm tra sau triển khai

1. Đăng nhập.
2. Nộp đơn.
3. Duyệt 3 cấp.
4. Ký OTP qua email.
5. Tải PDF và quét QR.
6. Gọi chatbot.
7. Tải biểu mẫu thư viện.
8. Gọi cron bằng secret.
9. Kiểm tra frontend gọi API cùng origin.
10. Kiểm tra giới hạn 4MB.

## 9. Bảng lỗi thường gặp

- `CORS`: kiểm tra CORS_ORIGINS không có `/` cuối.
- `4.5 MB`: tải lên bị giới hạn bởi MAX_UPLOAD_MB và giới hạn Vercel.
- Thiếu biến: xem bảng biến trong báo cáo.
- Prisma engine: chạy lại `prisma generate` với binary target rhel.
- OTP: kiểm tra SMTP và OTP_CHANNEL=EMAIL.
- Cold start: lần gọi đầu có thể chậm.

## 10. Quay lại

- Ứng dụng: Vercel Deployments → Promote deployment trước.
- CSDL: dùng bản sao `pg_dump` trước mỗi migration.
