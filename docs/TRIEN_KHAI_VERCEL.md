# Triển khai Cổng Một cửa lên Vercel

Tài liệu dành cho người vận hành không chuyên kỹ thuật. Thực hiện lần lượt; không cần nhớ tất cả một lúc.
Bản hướng dẫn trước đây được giữ tại [TRIEN_KHAI_VERCEL_BAN_NGAN.md](TRIEN_KHAI_VERCEL_BAN_NGAN.md).

## Mục lục

- [A. Vercel cung cấp gì](#a-vercel-cung-cấp-gì)
- [B. Gói miễn phí và chi phí](#b-gói-miễn-phí-và-chi-phí)
- [C. Checklist chuẩn bị](#c-checklist-chuẩn-bị)
- [D. Chuẩn bị máy Windows](#d-chuẩn-bị-máy-windows)
- [E. Cơ sở dữ liệu PostgreSQL](#e-cơ-sở-dữ-liệu-postgresql)
- [F. Kho lưu tệp Cloudflare R2](#f-kho-lưu-tệp-cloudflare-r2)
- [G. Email OTP bằng Brevo](#g-email-otp-bằng-brevo)
- [H. Gemini](#h-gemini)
- [I. Đưa mã lên GitHub](#i-đưa-mã-lên-github)
- [J. Triển khai backend](#j-triển-khai-backend)
- [K. Triển khai frontend](#k-triển-khai-frontend)
- [L. Vòng phụ thuộc miền](#l-vòng-phụ-thuộc-miền)
- [M. Deployment Protection](#m-deployment-protection)
- [N. Nạp dữ liệu demo và tri thức](#n-nạp-dữ-liệu-demo-và-tri-thức)
- [O. Tên miền riêng](#o-tên-miền-riêng)
- [P. Kiểm tra sau triển khai](#p-kiểm-tra-sau-triển-khai)
- [Q. Vận hành](#q-vận-hành)
- [R. Lỗi thường gặp](#r-lỗi-thường-gặp)
- [S. Bảo mật trước khi mở cho người thật](#s-bảo-mật-trước-khi-mở-cho-người-thật)
- [T. Phụ lục](#t-phụ-lục)

## A. Vercel cung cấp gì

| Thành phần | Vercel hoặc dịch vụ ngoài | Cách hoạt động |
|---|---|---|
| Giao diện React | Vercel frontend | Cung cấp tệp tĩnh trong thư mục `dist` |
| API Express | Vercel Function | `backend/api/index.ts` export ứng dụng Express |
| Cron | Vercel Cron Jobs | Gọi endpoint nội bộ theo lịch |
| CSDL | Neon qua Vercel Marketplace hoặc Neon trực tiếp | Vercel không thay PostgreSQL thành tệp local |
| Tệp PDF/upload | Cloudflare R2/S3/Supabase/AWS | Không lưu lâu dài trong thư mục function |
| Email OTP | Brevo SMTP hoặc SMTP tương thích | Backend đăng nhập SMTP rồi gửi thư |
| Chatbot AI | Google AI Studio/Gemini | Khóa chỉ nằm ở backend |

Serverless khác Docker:

- Function không có ổ đĩa lâu dài.
- Mỗi lần khởi động có thể chạy trên instance mới.
- Không nên dùng `setInterval` để giữ tác vụ nền.
- CSDL dùng chuỗi pooler trong runtime.
- Tệp PDF/tải lên phải đi qua S3 hoặc `/tmp` tạm thời.

Tài liệu được xác minh ngày 7/12/2026:

- [Express on Vercel](https://vercel.com/docs/frameworks/backend/express)
- [Vercel Functions duration](https://vercel.com/docs/functions/configuring-functions/duration)
- [Neon Vercel integration](https://neon.com/docs/guides/vercel-managed-integration)
- [Cloudflare R2 S3 API](https://developers.cloudflare.com/r2/api/s3-api/)

## B. Gói miễn phí và chi phí

| Dịch vụ | Điểm cần kiểm tra lại tại trang chính | Ảnh hưởng |
|---|---|---|
| Vercel Hobby | Thời gian function, body, cron, băng thông, deployment | Người dùng cần xem trang Pricing hiện hành |
| Neon | Giờ tính toán, dung lượng, nhánh và pool | Dừng/CSDL cần xem thanh toán |
| Cloudflare R2 | Dung lượng, số yêu cầu đọc/ghi và egress | Cần bucket riêng tư |
| Brevo | Số email/ngày hoặc/tháng theo gói | OTP có thể chưa đến |
| Gemini | Hạn mức theo model, project và quota | Hết quota → ứng dụng trả fallback hoặc SEARCH_ONLY |

Theo tài liệu Vercel đã truy cập ngày 7/12/2026:

- Hobby cung cấp cron tối đa một lần/ngày.
- Giá trị `maxDuration: 60` trong `backend/vercel.json` nằm trong giới hạn Hobby đã thấy.
- Tài liệu mới có thể đổi giới hạn. Luôn kiểm tra trang [Vercel Limits](https://vercel.com/docs/limits).
- Hobby được mô tả là mục đích cá nhân phi thương mại. Nhà trường kiểm tra điều khoản và thương mại riêng.

Không biết tình trạng giới hạn realtime của R2/Brevo/Neon/Gemini, soát lại trang pricing trước thanh toán.
Luôn dùng dữ liệu demo cho bản thử. Nếu dùng dữ liệu thật của sinh viên, Phòng CNTT nhà trường và Nghị định 13/2023/NĐ-CP phải được xem xét.

## C. Checklist chuẩn bị

- [ ] Máy có Git, Node 22 và PowerShell.
- [ ] Có tài khoản GitHub riêng tư.
- [ ] Có tài khoản Vercel.
- [ ] Có PostgreSQL Neon hoặc PostgreSQL ngoài.
- [ ] Có bucket R2/S3 riêng tư.
- [ ] Có SMTP Brevo hoặc SMTP thật.
- [ ] Có khóa Gemini nếu dùng chatbot sinh văn bản.
- [ ] Đã sao lưu CSDL trước migration.
- [ ] Đã tạo khóa bí mật bằng script.
- [ ] Đã chạy `predeploy:check`.

Ước lượng:

| Việc | Thời gian |
|---|---|
| Cài công cụ và tài khoản | 20–60 phút |
| Tạo CSDL | 10–20 phút |
| Tạo bucket và SMTP | 15–30 phút |
| Triển khai backend/frontend | 20–40 phút |
| Nạp dữ liệu và kiểm tra tay | 30–60 phút |

## D. Chuẩn bị máy Windows

Mở PowerShell tại thư mục dự án.

```powershell
node -v
npm -v
git --version
docker info
```

Node phải bắt đầu bằng `v22`. Nếu `v24` hoặc khác, không tự nâng/cài trong tài liệu này.

Tạo khóa bí mật:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\tao-khoa-bi-mat.ps1
```

Không gửi kết quả ra Git. Lưu ba giá trị vào trình quản lý mật khẩu.

Tạo tệp môi trường local từ mẫu:

```powershell
Copy-Item .\docs\mau-env-vercel-backend.txt .\backend\.env.vercel.local
code .\backend\.env.vercel.local
```

Tệp `.env.vercel.local` đã nằm trong `.gitignore` nếu tên bắt đầu `.env`.

Chạy kiểm tra không kết nối ngoài:

```powershell
Set-Location .\backend
npm run predeploy:check -- --env-file .\.env.vercel.local --bo-qua-ket-noi
```

Khi đã có CSDL/S3/SMTP/Gemini thật:

```powershell
npm run predeploy:check -- --env-file .\.env.vercel.local --kiem-tra-ghi
```

Không chạy `--kiem-tra-ghi` trừ khi bucket cho phép ghi/xóa.

## E. Cơ sở dữ liệu PostgreSQL

### E1. Neon qua Vercel Marketplace

1. Mở Vercel Dashboard.
2. Chọn **Storage**.
3. Chọn **Create / Browse Marketplace**.
4. Chọn Neon Postgres.
5. Chọn gói, region và database/project.
6. Chọn project Vercel đa dịch vụ và môi trường Production.

Neon managed integration đã xác minh từ tài liệu ngày 7/12/2026 có thể tiêm:
`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `PGHOST`, `PGHOST_UNPOOLED`,
`PGUSER`, `PGDATABASE`, `PGPASSWORD`.

Tên có thể đổi. Nếu integration không tạo đúng tên `DATABASE_URL`, thêm biến:

```text
DATABASE_URL = chuỗi pooled từ dashboard tích hợp
```

Không dùng chuỗi pooled cho migration/pg_dump. Với migration, dùng `DATABASE_URL_UNPOOLED`.

### E2. Tạo Neon trực tiếp

1. Mở [Neon](https://neon.tech).
2. Tạo tài khoản.
3. Tạo project.
4. Chọn region gần Singapore nếu giao diện cho phép.
5. Mở **Connect**.
6. Sao chép **Pooled connection** và **Direct connection**.

Chuỗi runtime trên Vercel cần pooler. Nếu không có tham số, thêm:

```text
?sslmode=require&pgbouncer=true&connection_limit=1
```

Ví dụ hai dạng URL:

```text
Prisma runtime: postgresql://USER:PASSWORD@pooler.example.invalid/motcua?sslmode=require&pgbouncer=true&connection_limit=1&schema=public
libpq/pg_dump:   postgresql://USER:PASSWORD@pooler.example.invalid/motcua?sslmode=require
```

`schema`, `pgbouncer` và `connection_limit` là tham số Prisma, không phải
tham số libpq của `psql`/`pg_dump`/`pg_restore`. Script bên dưới bỏ các tham số
Prisma và giữ `sslmode` cùng các tham số còn lại. Migration nên dùng chuỗi direct,
không pooler.
Nếu mật khẩu chứa ký tự đặc biệt như `@`, `:`, `/` hoặc `%`, hãy mã hóa phần
mật khẩu theo `%xx` trong URL trước khi gán `DATABASE_URL`.

Chuẩn bị PowerShell:

```powershell
$env:DATABASE_URL='postgresql://USER:PASSWORD@DIRECT_HOST/DATABASE?sslmode=require&schema=public'
Set-Location .\backend
npx prisma generate
npx prisma migrate deploy
npx prisma migrate status
```

Không thay migration cũ.

Sao lưu/kiểm tra bằng chuỗi libpq. Mặc định script che mật khẩu khi hiển thị;
`-ChoPhepHienMatKhau` chỉ dùng khi gán kết quả vào biến cần truyền cho công cụ:

```powershell
$env:DATABASE_URL='postgresql://USER:PASSWORD@DIRECT_HOST/DATABASE?sslmode=require&schema=public'
$libpqUrl = & ..\scripts\chuoi-ket-noi-libpq.ps1 -Url $env:DATABASE_URL -ChoPhepHienMatKhau
psql "$libpqUrl" -c "SELECT 1"
pg_dump -Fc "$libpqUrl" -f .\motcua-before-migrate.dump
```

Khôi phục:

```powershell
pg_restore --clean --if-exists -d "$libpqUrl" .\motcua-before-migrate.dump
```

## F. Kho lưu tệp Cloudflare R2

1. Tạo tài khoản Cloudflare R2.
2. Chọn **R2 Object Storage**.
3. Chọn **Create bucket**.
4. Đặt tên riêng, ví dụ `motcua-private-demo`.
5. Không bật public access.
6. Mở **Manage R2 API tokens**.
7. Chọn **Create Account API token**.
8. Chọn quyền **Object Read & Write**.
9. Giới hạn token vào bucket vừa tạo.
10. Lưu Access Key ID và Secret Access Key.
11. Lấy Account ID ở dashboard.

Các biến backend:

```text
STORAGE_DRIVER=s3
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=<tên-bucket>
S3_ACCESS_KEY_ID=<Access Key ID>
S3_SECRET_ACCESS_KEY=<Secret Access Key>
S3_FORCE_PATH_STYLE=true
```

Thử kết nối chỉ đọc:

```powershell
Set-Location .\backend
npm run predeploy:check -- --env-file .\.env.vercel.local
```

Thử ghi/xóa một đối tượng tạm:

```powershell
npm run predeploy:check -- --env-file .\.env.vercel.local --kiem-tra-ghi
```

Supabase Storage hoặc AWS S3 có thể thay R2 nếu `S3_ENDPOINT`, credentials và `S3_FORCE_PATH_STYLE` phù hợp.

## G. Email OTP bằng Brevo

1. Tạo tài khoản Brevo.
2. Xác minh địa chỉ người gửi hoặc tên miền.
3. Mở **SMTP & API**.
4. Tạo SMTP key.
5. Ghi lại host, port, login và password/key.

Điền backend:

```text
OTP_CHANNEL=EMAIL
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=<login SMTP>
SMTP_PASS=<SMTP key>
MAIL_FROM=<địa chỉ đã xác minh>
```

Khuyến nghị duy nhất cho production là `OTP_CHANNEL=EMAIL`. Mã hiện chỉ có nhà
cung cấp gửi email; SMS chưa được tích hợp nhà cung cấp. Nếu đặt `OTP_CHANNEL=SMS`
ở production, OTP sẽ không được gửi. `CONSOLE` cũng bị từ chối.
OTP không hiện trong API hoặc log. Hết giới hạn gửi hoặc thư vào spam, xem dashboard Brevo và hòm spam.

## H. Gemini

1. Mở Google AI Studio.
2. Tạo API key.
3. Đặt `GEMINI_API_KEY` chỉ ở backend.
4. Giữ `GEMINI_MODEL=gemini-2.5-flash`.
5. Giữ `GEMINI_EMBED_MODEL=gemini-embedding-001`.

Gói miễn phí thay đổi theo model và vùng. Hết quota 429/404/không gọi được:
- chatbot có thể suy giảm về tra cứu từ khóa;
- ingest có thể dùng chế độ không embedding;
- không đưa GEMINI_API_KEY vào VITE_.

## I. Đưa mã lên GitHub

Repository phải riêng tư khi chứa tài liệu/bản demo.

```powershell
git status --short --branch
git ls-files "*.env" ".env*"
git remote -v
git remote add origin https://github.com/<tài-khoản>/<tên-repo>.git
git push origin main
```

Chỉ push sau khi rà soát `git status` và chắc chắn không có `.env`, khóa hoặc dump
trong thay đổi. Nếu Windows hỏi xác thực, dùng GitHub browser sign-in hoặc
credential manager.

## J. Triển khai project Vercel đa dịch vụ

1. Mở Vercel Dashboard → **Add New → Project** và import repository GitHub một lần.
2. Giữ **Root Directory** ở thư mục gốc repository để Vercel đọc `vercel.json`.
3. Cấu hình trong `vercel.json` tạo hai dịch vụ: `backend` (Express, thư mục
   `backend`) và `frontend` (Vite, thư mục `frontend`); mỗi dịch vụ được build
   độc lập.
4. Giữ Node.js `22.x` và thiết lập biến môi trường Production cho các dịch vụ
   tương ứng từ bảng phụ lục.
5. Triển khai một lần từ project này; không tạo project backend/frontend riêng.

Hai dịch vụ đều được công khai qua rewrite ở cấp project: `/api/*` đến `backend`,
còn `/*` đến `frontend`. API giữ nguyên prefix `/api/v1`; kiểm tra:

```powershell
curl.exe "https://<miền-production>/api/v1/health"
```

Phản hồi mong đợi có `db: true` hoặc `success: true`. Trình duyệt gọi API cùng
origin, vì vậy không cần binding giữa hai dịch vụ. Backend hiện chỉ gọi database,
SMTP, storage và Gemini bên ngoài.

Ở môi trường local, chạy `vercel dev` từ thư mục gốc để khởi động và kiểm tra
cả hai dịch vụ cùng router.

## K. Cấu hình frontend trong cùng project

Biến frontend:

```text
VITE_USE_MOCK=false
VITE_REAL_SERVICES=auth,applications,approvals,otp,delegations,documents,templates,verify,notifications,audit,library,chat,requesttypes,workflows,admin,catalog
VITE_API_URL=/api/v1
VITE_MAX_UPLOAD_MB=4
```

Danh sách đầy đủ khớp nhóm trong `frontend/src/services/index.ts` và
`frontend/.env.example`: `auth`, `applications`, `approvals`, `otp`,
`delegations`, `documents`, `templates`, `verify`, `notifications`, `audit`,
`library`, `chat`, `requesttypes`, `workflows`, `admin`, `catalog`. Nhóm chatbot
được gọi là `chat`. Nếu thiếu một nhóm, riêng nhóm đó tiếp tục dùng mock dù
`VITE_USE_MOCK=false`.

Mọi đường dẫn ngoài `/api/*` đi đến SPA; deep link như `/dang-nhap` được fallback
về `index.html`. Mỗi khi đổi biến `VITE_*`, phải Redeploy project.

## L. Cấu hình miền

Gán một domain cho project đa dịch vụ. Đặt `VITE_API_URL=/api/v1`; đặt
`CORS_ORIGINS` và `PUBLIC_DOMAIN` của backend theo origin HTTPS đó, không có dấu
`/` cuối. Sau khi đổi biến hoặc domain, Redeploy project.

Ví dụ giả:

```text
Project: https://motcua-gia.vercel.app
VITE_API_URL: /api/v1
CORS_ORIGINS: https://motcua-gia.vercel.app
PUBLIC_DOMAIN: https://motcua-gia.vercel.app
```

## M. Deployment Protection

Nếu mở trang thấy `Authentication Required`/401 ở backend trong khi frontend đã đăng nhập:
- Vercel Project → Settings → Deployment Protection.
- Với Production public, bật chế độ phù hợp để người dùng thường không phải đăng nhập Vercel.
- Kiểm tra Preview deployments có bảo vệ riêng.

Nếu Deployment Protection đang bật, trình duyệt/API có thể nhận 401 trước khi ứng dụng chạy.
Xem tài liệu hiện hành trước khi đổi bảo mật:
[Vercel Deployment Protection](https://vercel.com/docs/deployment-protection).

## N. Nạp dữ liệu demo và tri thức

Chỉ dùng CSDL mới dành riêng cho demo. Seed sẽ từ chối `NODE_ENV=production`,
yêu cầu xác nhận chính xác host với CSDL từ xa và từ chối nếu đã có người dùng
không gắn `is_demo=true`. Lệnh sau cố ý đặt môi trường chạy seed là development;
chỉ thực hiện khi đã kiểm tra đúng CSDL demo.

```powershell
$env:DATABASE_URL='postgresql://USER:PASSWORD@DIRECT_HOST/motcua-demo-db?sslmode=require&schema=public'
$env:NODE_ENV='development'
Set-Location .\backend
npx prisma migrate deploy
npm run seed -- --xac-nhan-tu-xa=<host-trong-DATABASE_URL>

# Kiểm tra seed qua libpq
$libpqUrl = & ..\scripts\chuoi-ket-noi-libpq.ps1 -Url $env:DATABASE_URL -ChoPhepHienMatKhau
psql "$libpqUrl" -c "SELECT count(*) AS users, count(*) FILTER (WHERE is_demo) AS demo_users FROM users;"
```

Dọn dữ liệu demo khi cần:

```powershell
npm run demo:purge
```

Chỉ nạp chatbot khi đã kiểm tra lại đúng CSDL đích:

```powershell
$env:GEMINI_API_KEY='<khóa của bạn>'
npm run chatbot:ingest -- --no-embed
```

`--no-embed` chạy chế độ từ khóa và không gọi API Gemini.
77 biểu mẫu nằm trong `frontend/public/tai-lieu/` và frontend phục vụ tĩnh.

## O. Tên miền riêng

1. Vercel Project → Domains.
2. Thêm miền.
3. Thêm bản ghi DNS A/CNAME theo hướng dẫn Vercel.
4. Chờ DNS xác minh.
5. Sửa `PUBLIC_DOMAIN`, `CORS_ORIGINS`, `VITE_API_URL`.
6. Redeploy project đa dịch vụ.

[ẢNH CẦN CHỤP: màn hình Domains và bản ghi DNS]

## P. Kiểm tra sau triển khai

Chạy:

```powershell
.\scripts\kiem-tra-tu-xa.ps1 `
  -Backend 'https://<miền-production>' `
  -Frontend 'https://<miền-production>'
```

Với tài khoản demo và cron:

```powershell
.\scripts\kiem-tra-tu-xa.ps1 `
  -Backend 'https://<miền-production>' `
  -Frontend 'https://<miền-production>' `
  -TaiKhoan '<ma-demo>' `
  -MatKhau '<mat-khau-demo>' `
  -CronSecret '<CRON_SECRET>'
```

Lệnh không ghi mật khẩu ra tệp.

Danh sách thử tay tối thiểu 15 bước:

1. Mở trang chủ công khai.
2. Đăng nhập từng vai trò.
3. Nộp hồ sơ.
4. Tải tệp dưới 4MB.
5. Từ chối tệp trên giới hạn.
6. Duyệt bước 1.
7. Duyệt bước 2 có OTP email.
8. Duyệt bước 3.
9. Tải PDF.
10. Quét QR bằng điện thoại.
11. Xác thực văn bản công khai.
12. Chatbot hỏi/đáp.
13. Chatbot chuyển cán bộ.
14. Tải thư viện biểu mẫu.
15. Kiểm tra thông báo và mobile.

## Q. Vận hành

- Runtime Logs: xem lỗi và request.
- Cron: kiểm tra trong Vercel Project → Cron Jobs.
- Sao lưu CSDL trước migration hoặc thay đổi dữ liệu lớn.
- Đổi `JWT_SECRET` sẽ đăng xuất người dùng.
- Đổi `SIGNATURE_HMAC_SECRET` có thể làm chữ ký cũ không xác minh.
- Không xoay HMAC sau khi đã cấp văn bản trừ khi có kế hoạch xác minh lại.
- Nâng cấp: push nhánh → redeploy → chạy health + 5 luồng chính.
- Kiểm tra dung lượng S3, gửi thư Brevo, quota Gemini và chi phí Neon.

## R. Lỗi thường gặp

| Triệu chứng / nơi thấy | Nguyên nhân | Cách sửa |
|---|---|---|
| `TỪ CHỐI KHỞI ĐỘNG: production đang thiếu cấu hình` | Thiếu JWT/HMAC/CORS/domain/storage/OTP | Chạy predeploy; điền từng biến |
| `TỪ CHỐI KHỞI ĐỘNG: NODE_ENV=... thiếu SIGNATURE_HMAC_SECRET` | HMAC mặc định dev | Tạo HMAC mới >=48 ký tự |
| `500 FUNCTION_INVOCATION_FAILED` | Function crash/module hoặc env | Mở Runtime Logs và Build Logs |
| Prisma `P1001/P1002` | Sai host, TLS, DNS hoặc CSDL tắt | Kiểm tra DATABASE_URL và region |
| Prisma `P2024` | Pool/hết connection | Dùng pooler, connection_limit=1 |
| `prepared statement already exists` | PgBouncer/Prisma cấu hình sai | Dùng pooler transaction và không prepared statement |
| CORS block | Origin sai hoặc có `/` cuối | Sửa CORS_ORIGINS thành HTTPS không dấu `/` |
| Preflight 404 | Rewrite/backend route sai | Kiểm tra `/api/v1/health` và rewrite `/api` |
| 401 Authentication Required | Deployment Protection/Vercel Auth | Tắt/bật public ở Production đúng |
| 413 payload too large | Vượt 4MB hoặc limit Vercel | Giảm tệp hoặc dùng upload S3 trực tiếp |
| 504 timeout | LLM/DB/cron quá lâu | Giảm công việc, tối ưu truy vấn, xem duration |
| SSE chatbot cắt chữ | Buffering/proxy | Giữ no-transform, flushHeaders, X-Accel-Buffering |
| Cron không chạy | Thiếu secret hoặc cron biểu thức | Kiểm tra bearer secret và dashboard cron |
| `vercel.json` cron deploy lỗi | Lịch/schedule không hợp lệ | Dùng `"0 20 * * *"` một lần/ngày |
| OTP không đến | SMTP sai/spam/quota | Xác minh MAIL_FROM, xem spam/Brevo |
| PDF font vỡ dấu | Font thiếu AFM/TTF | Kiểm tra assets và pdfkit includeFiles |
| QR trỏ localhost | PUBLIC_DOMAIN sai | Sửa `PUBLIC_DOMAIN=https://...` |
| Tệp mất sau cold start | STORAGE_DRIVER=local | Đổi S3 và nạp lại tệp |
| R2 403/SignatureDoesNotMatch | Endpoint/key/bucket sai | Kiểm tra Account ID và khóa |
| Gemini 429/404 | Quota/tên model | Xem quota, dùng tên model hiện có |
| VITE biến không đổi | Biến build-time | Redeploy frontend |
| Reload trang con 404 | SPA rewrite thiếu | Kiểm tra frontend/vercel.json |
| Build lỗi Node/lockfile | Sai Node hoặc lock lệch | Node 22, `npm ci` |
| Migration drift | Schema/migration không khớp | Chạy migrate diff/status; migration chatbot mới chỉ bổ sung FK nullable, không sửa migration cũ |
| Quên migrate | Thiếu bảng | Chạy migrate deploy bằng direct URL |
| Đồng hồ SLA lệch | Múi giờ cron | Cron 20:00 UTC = 03:00 giờ Việt Nam |
| Đăng nhập trống danh sách | Chưa seed demo | Chạy seed và kiểm tra CSDL |
| Nút đăng nhập nhanh không hiện | Production bắt buộc tắt | Đây là hành vi đúng |

## S. Bảo mật trước khi mở cho người thật

- Tạo khóa bí mật mới và riêng.
- Tắt `ENABLE_QUICK_LOGIN`.
- Không dùng tài khoản demo cho người thật.
- Bucket không public.
- CORS chỉ đúng miền production.
- Bật 2FA cho GitHub, Vercel, Neon, R2 và Brevo.
- Bật Deployment Protection phù hợp.
- Sao lưu CSDL trước migration.
- Chạy `git grep` và kiểm tra Git không chứa `.env`, khóa hoặc dump.
- Quyết định dữ liệu người dùng với Phòng CNTT nhà trường.

## T. Phụ lục

### Bảng biến môi trường backend

| Tên | Dịch vụ | Production bắt buộc | Mặc định | Ví dụ giả | Cách lấy |
|---|---|---|---|---|---|
| NODE_ENV | backend | Có | none | production | Chọn cố định |
| DATABASE_URL | backend | Có | none | PostgreSQL URL giả | Neon pooler |
| JWT_SECRET | backend | Có >=48 | dev-only | chuỗi giả | script tạo khóa |
| SIGNATURE_HMAC_SECRET | backend | Có >=48 | dev-only | chuỗi giả | script tạo khóa |
| SIGNATURE_PROVIDER | backend | Không | INTERNAL_HMAC | INTERNAL_HMAC | Giữ mặc định |
| CORS_ORIGINS | backend | Có | localhost | https://motcua-gia.vercel.app | Miền project |
| PUBLIC_DOMAIN | backend | Có HTTPS | localhost | https://motcua-gia.vercel.app | Miền project |
| STORAGE_DRIVER | backend | Có s3 | local | s3 | Chọn S3 |
| S3_ENDPOINT | backend | Nếu s3 | none | R2 endpoint giả | R2 |
| S3_REGION | backend | Nếu s3 | auto | auto | R2 dùng auto |
| S3_BUCKET | backend | Nếu s3 | none | motcua-private-demo | Tên bucket |
| S3_ACCESS_KEY_ID | backend | Nếu s3 | none | gia-tri-gia | R2 API token |
| S3_SECRET_ACCESS_KEY | backend | Nếu s3 | none | gia-tri-gia | R2 API token |
| S3_FORCE_PATH_STYLE | backend | Nếu s3 | false | true | R2 thường true |
| MAX_UPLOAD_MB | backend | Có <=4 | 5 local/4 Vercel | 4 | Giữ 4 |
| CRON_SECRET | backend | Có >=40 | none | chuỗi giả | script tạo khóa |
| ENABLE_QUICK_LOGIN | backend | Có false | false | false | Giữ false |
| OTP_CHANNEL | backend | Có | suy ra env | EMAIL | Email Brevo; đây là kênh duy nhất hiện có nhà cung cấp |
| SMTP_HOST | backend | Nếu EMAIL | none | smtp-relay.brevo.com | Brevo |
| SMTP_PORT | backend | Nếu EMAIL | 587 | 587 | Brevo |
| SMTP_USER | backend | Nếu EMAIL | none | gia-tri-gia | Brevo |
| SMTP_PASS | backend | Nếu EMAIL | none | gia-tri-gia | Brevo |
| MAIL_FROM | backend | Nếu EMAIL | none | no-reply@example.invalid | Người gửi đã verify |
| GEMINI_API_KEY | backend | Không bắt buộc | none | gia-tri-gia | Google AI Studio |
| GEMINI_MODEL | backend | Không | gemini-2.5-flash | gemini-2.5-flash | Theo quota/model |
| GEMINI_EMBED_MODEL | backend | Không | gemini-embedding-001 | gemini-embedding-001 | Theo quota/model |
| CHAT_RETENTION_DAYS | backend | Không | 90 | 90 | Giữ mặc định |
| ENABLE_SLA_JOB | backend | Không | true | false production runtime cron thay interval | Cron |

### Điều kiện từ chối khởi động production

| Thông báo thật | Cách sửa |
|---|---|
| `JWT_SECRET ngẫu nhiên >= 32 ký tự` | Tạo JWT_SECRET riêng đủ dài |
| `SIGNATURE_HMAC_SECRET ngẫu nhiên >= 32 ký tự` | Tạo SIGNATURE_HMAC_SECRET riêng |
| `SIGNATURE_RSA_PRIVATE_KEY (PEM)...` | Chỉ cần nếu dùng RSA_SHA256 |
| `OTP_CHANNEL thật (EMAIL/SMS)...` | Đặt EMAIL; SMS chưa có nhà cung cấp và sẽ không gửi OTP |
| `CORS_ORIGINS...` | Điền origin HTTPS, không "*" |
| `PUBLIC_DOMAIN không được trỏ localhost` | Điền miền frontend HTTPS |
| `STORAGE_DRIVER=s3 cho môi trường Vercel` | Đặt s3 |
| `ENABLE_QUICK_LOGIN=false` | Tắt quick login |
| `OTP_CHANNEL và cấu hình SMTP hợp lệ` | Điền SMTP đầy đủ |

### Npm script thật

| Script | Mục đích |
|---|---|
| `npm run migrate:deploy` | Áp migration bằng chuỗi direct |
| `npm run seed` | Nạp dữ liệu seed |
| `npm run demo:purge` | Xóa dữ liệu demo |
| `npm run chatbot:ingest` | Nạp tri thức chatbot |
| `npm run smoke` | Chạy luồng smoke |
| `npm run check-integrity` | Kiểm tra toàn vẹn CSDL |
| `npm run predeploy:check` | Kiểm tra cấu hình trước deploy |

### Sơ đồ kiến trúc

```mermaid
flowchart LR
  U[Người dùng] --> F[Vercel Frontend React]
  F -->|VITE_API_URL| B[Vercel Express Function]
  B --> N[(Neon PostgreSQL pooler)]
  B --> R[(R2/S3 bucket riêng tư)]
  B --> S[SMTP Brevo]
  B --> G[Gemini API]
  C[Vercel Cron] -->|Bearer CRON_SECRET| B
```

### Sơ đồ triển khai

```mermaid
flowchart TD
  A[Tạo khóa] --> B[Tạo Neon]
  B --> C[Migration bằng direct URL]
  C --> D[Tạo R2 và Brevo]
  D --> E[Predeploy check]
  E --> F[Deploy backend]
  F --> G[Deploy frontend]
  G --> H[Cập nhật CORS backend]
  H --> I[Redeploy backend]
  I --> J[Kiểm tra từ xa]
```

### Thuật ngữ

| Thuật ngữ | Giải thích |
|---|---|
| Serverless | Chạy code theo request, không có máy/máy chủ tự giữ |
| Cold start | Function mất thêm thời gian khởi động lần đầu |
| Pooler | Trung gian kết nối CSDL giúp serverless dùng ít kết nối |
| Bucket | Kho đối tượng chứa tệp, tương tự thư mục |
| SMTP | Giao thức backend dùng để gửi email OTP |
| Cron | Lệnh chạy định kỳ |
| Rewrite | Chuyển URL công khai tới hàm/tệp khác |
| CORS | Quy tắc cho request cross-origin; frontend production gọi API cùng origin |

### Danh sách tài liệu chính thức

- Vercel Express: https://vercel.com/docs/frameworks/backend/express
- Vercel Function duration: https://vercel.com/docs/functions/configuring-functions/duration
- Vercel Limits: https://vercel.com/docs/limits
- Vercel Deployment Protection: https://vercel.com/docs/deployment-protection
- Neon pooling: https://neon.com/docs/connect/connection-pooling
- Neon Vercel integration: https://neon.com/docs/guides/vercel-managed-integration
- Cloudflare R2 S3: https://developers.cloudflare.com/r2/api/s3-api/
- Google Gemini rate limits: https://ai.google.dev/gemini-api/docs/rate-limits
