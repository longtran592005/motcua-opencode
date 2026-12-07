# HƯỚNG DẪN VẬN HÀNH TRỢ LÝ ẢO (CHATBOT)

Tài liệu này hướng dẫn bật tính năng Trợ lý ảo (chatbot) trong môi trường phát triển:
áp migration (chỉ bổ sung), nạp kho tri thức từ 77 tài liệu thư viện, cấu hình khoá
Gemini và kiểm thử tay 8 bước. Quyết định thiết kế: xem `docs/QUYET_DINH.md` (Nhóm F).

---

## 1. CSDL phát triển — áp migration (CHỈ THÊM)

Các migration chatbot hiện có và migration đồng bộ mới:
`20261104010000_chatbot_knowledge_handoff`,
`20261105120000_chatbot_chunk_embed_meta`,
`20261207090000_dong_bo_schema_chatbot`.
Không sửa migration đã tồn tại. Migration đồng bộ chỉ thêm FK nullable
`chat_handoffs.answered_by` với `NOT VALID`; không xóa hoặc đổi dữ liệu cũ.

**Đối tượng DO MIGRATION NÀY TẠO** (đối chiếu từng dòng với `migration.sql`):
- 5 enum: `KnowledgeSourceType`, `KnowledgeStatus`, `FeedbackRating`, `HandoffStatus`, `ChatMode`.
- 4 bảng: `knowledge_documents`, `knowledge_chunks`, `chat_feedback`, `chat_handoffs`;
  + bảng phụ mã `chat_handoff_code_year`.
- 2 hàm: `next_ma_chat_handoff()`, `sync_chat_handoff_sequence()`.
- 5 cột nullable thêm vào `chat_messages` (bảng CÓ SẴN của dự án): `hanh_dong`, `che_do`, `mo_hinh`, `thoi_gian_ms`, `nguoi_dung_id`.
- 7 index.

> `chat_sessions` và `chat_messages` là bảng CÓ SẴN của dự án — migration **KHÔNG tạo**
> hai bảng này, chỉ Thêm cột nullable vào `chat_messages`.

> ⚠️ Các kiểm tra ở đợt chỉnh sửa này chỉ dùng CSDL tạm trong `postgres_test`.
> Migration **chưa áp lên CSDL dev của người dùng**. Người dùng tự thực hiện
> quy trình dưới đây sau khi xác nhận bản sao lưu và đích CSDL.

### 1.1. Quy trình áp lên dev (qua Prisma, ghi `_prisma_migrations`)

```powershell
# Chạy tại thư mục gốc repository; URL Prisma dùng password percent-encoded nếu cần.
$repo = (git rev-parse --show-toplevel).Trim()
$env:DATABASE_URL='postgresql://motcua:<mat-khau-dev>@localhost:5433/motcua?sslmode=prefer&schema=public'
$libpqUrl = & "$repo\scripts\chuoi-ket-noi-libpq.ps1" -Url $env:DATABASE_URL -ChoPhepHienMatKhau
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
pg_dump -Fc "$libpqUrl" -f "$repo\backend\backups\dev-truoc-chatbot-$stamp.dump"
psql "$libpqUrl" -c "SELECT 1"

# BƯỚC 1: kiểm tra trạng thái; migrate deploy chỉ áp migration còn thiếu.
Set-Location "$repo\backend"
npx prisma migrate status
npx prisma migrate deploy
npx prisma generate

# BƯỚC 2: đối chiếu trạng thái và ghi nhận migration đồng bộ.
npx prisma migrate status
psql "$libpqUrl" -c "SELECT migration_name, finished_at FROM _prisma_migrations WHERE migration_name = '20261207090000_dong_bo_schema_chatbot';"
```

KHÔNG dùng `psql -f migration.sql` — cách này KHÔNG ghi `_prisma_migrations`, làm
Prisma tưởng migration chưa áp và có thể re-apply gây mâu thuẫn.
Migration chưa được chạy trên dev; người dùng tự xác nhận và thực hiện sau khi
đã xem `migrate status` và có bản sao lưu.

### 1.2. Khôi phục dev từ bản sao lưu (khi sai/cần lùi)

Chiến lược an toàn: khôi phục vào DB MỚI, đối chiếu, rồi mới hoán đổi. `motcua_lv`
là "bản lưu hiện trạng" — sau khi chạy ổn có thể giữ lại hoặc xóa sau.

```powershell
$repo = (git rev-parse --show-toplevel).Trim()
$env:DATABASE_URL='postgresql://motcua:<mat-khau-dev>@localhost:5433/motcua?sslmode=prefer&schema=public'
$libpqUrl = & "$repo\scripts\chuoi-ket-noi-libpq.ps1" -Url $env:DATABASE_URL -ChoPhepHienMatKhau
$dump = "$repo\backend\backups\dev-truoc-chatbot-<stamp>.dump"
$libpqAdminUrl = $libpqUrl -replace '/motcua(\?|$)', '/postgres$1'

# B1: giữ hiện trạng dev sang DB tạm, rồi tạo dev sạch
psql "$libpqAdminUrl" `
  -c "ALTER DATABASE motcua RENAME TO motcua_lv;" `
  -c "CREATE DATABASE motcua OWNER motcua;"

# B2: khôi phục bản sao lưu vào dev (đầy đủ schema + data checkpoint trước chatbot)
pg_restore --clean --if-exists -d "$libpqUrl" $dump

# B3: đối chiếu xong, ổn thì có thể xóa DB tạm (tự quyết khi nào)
# psql "$libpqUrl" `
#   -c "DROP DATABASE motcua_lv;"
```

`pg_dump`/`pg_restore`/`psql` dùng URL libpq đã lọc từ URL Prisma. Prisma cần
`schema=`, còn libpq không hiểu `schema=`, `pgbouncer=` hoặc `connection_limit=`.
Để xem chuỗi đã lọc mà không lộ mật khẩu, bỏ cờ `-ChoPhepHienMatKhau`.

### 1.3. Rollback thủ công (khi THẬT SỰ cần — chỉ gỡ đúng đối tượng do migration chatbot tạo)

```sql
-- Gỡ bảng tri thức/handoff/feedback + bảng phụ mã (FK cascade xử lý chunk)
DROP TABLE IF EXISTS chat_feedback CASCADE;
DROP TABLE IF EXISTS chat_handoffs CASCADE;
DROP TABLE IF EXISTS knowledge_chunks CASCADE;
DROP TABLE IF EXISTS knowledge_documents CASCADE;
DROP TABLE IF EXISTS chat_handoff_code_year CASCADE;
-- Gỡ 5 cột nullable khỏi chat_messages (bảng CÓ SẴN, KHÔNG xóa bảng)
ALTER TABLE chat_messages
  DROP COLUMN IF EXISTS hanh_dong, DROP COLUMN IF EXISTS che_do, DROP COLUMN IF EXISTS mo_hinh,
  DROP COLUMN IF EXISTS thoi_gian_ms, DROP COLUMN IF EXISTS nguoi_dung_id;
-- Gỡ hàm sinh mã handoff và bảng phụ mã
DROP FUNCTION IF EXISTS next_ma_chat_handoff();
DROP FUNCTION IF EXISTS sync_chat_handoff_sequence();
-- Gỡ enum (chỉ khi chắc chắn không còn cột nào tham chiếu)
DROP TYPE IF EXISTS "KnowledgeSourceType";
DROP TYPE IF EXISTS "KnowledgeStatus";
DROP TYPE IF EXISTS "FeedbackRating";
DROP TYPE IF EXISTS "HandoffStatus";
DROP TYPE IF EXISTS "ChatMode";
-- Đồng bộ sách lược: QUAN TRỌNG — KHÔNG bao giờ xóa chat_sessions, chat_messages,
-- users hoặc bất kỳ bảng nào khác; rollback ở trên chỉ gỡ đúng đối tượng do migration chatbot tạo.
DELETE FROM _prisma_migrations WHERE migration_name = '20261104010000_chatbot_knowledge_handoff';
```

---

## 2. Khoá Gemini (KHÔNG RÒ KHOÁ)

- Khoá **chỉ** đặt trong `backend/.env`, biến `GEMINI_API_KEY=…` (+ tùy chọn
  `GEMINI_MODEL=gemini-2.5-flash`,
  `GEMINI_EMBED_MODEL=gemini-embedding-001` — mặc định, xem F2 `docs/QUYET_DINH.md`).
- KHÔNG đặt khoá vào frontend, không commit, không in ra log.
- Không có khoá: chatbot vẫn chạy ở **chế độ chỉ-tìm-kiếm SEARCH_ONLY**
  (trả danh sách tài liệu + nút chuyển cán bộ) — lỗi mô hình không làm chết tính năng.
- Có khoá: lúc khởi động backend tự kiểm tra cả 2 mô hình bằng cách liệt kê
  danh sách mô hình Gemini (`warnIfModelMissing`); sai tên nào cũng chỉ
  **log cảnh báo rõ** và **suy giảm an toàn** — Với mô hình embedding sai,
  runtime bỏ hẳn vector truy vấn, truy xuất chạy thuần từ khóa (không sập).

```powershell
Add-Content backend\.env "GEMINI_API_KEY=<khoá của bạn>"
# Khởi động lại backend sau khi thêm khoá
```

Sau khi **lần đầu** có khoá, nạp lại tri thức để sinh embedding thật:

```powershell
Set-Location backend
$env:DATABASE_URL='postgresql://motcua:<mật khẩu>@localhost:5434/motcua_test?schema=public'
npm run chatbot:ingest     # 67 tài liệu mới/cập nhật, 2 tệp .xls không đọc được (bỏ qua)
```

Mỗi đoạn tri thức có embedding được ghi kèm **tên mô hình** + **số chiều**
(`mo_hinh_embedding`, `so_chieu_embedding` trong bảng `knowledge_chunks`).
**Đổi `GEMINI_EMBED_MODEL` ⇒ phải nạp lại** — script phát hiện đoạn có vector
theo mô hình khác/không rõ tên và báo:
`embedding cũ, hãy chạy chatbot:ingest --force` (script `--force` re-embed
toàn bộ, tự chặn khi không có khoá để không xoá mất vector cũ).

Script `chatbot:ingest` an toàn để chạy lại (bỏ qua tài liệu không đổi theo `content_hash`).

---

## 3. Nạp kho tri thức (77 tài liệu thư viện)

**Hai mẫu lệnh — PHẢI đổi `DATABASE_URL` đúng CSDL đang nạp** (kho tri thức nằm trong
CSDL, nạp vào CSDL nào chỉ phục vụ CSDL đó):

```powershell
# MẪU A — nạp vào CSDL TEST (dùng khi phát triển/kiểm thử; hiện đã nạp xong):
Set-Location backend
$env:DATABASE_URL='postgresql://motcua:motcua@localhost:5434/motcua_test?schema=public'
npm run chatbot:ingest

# MẪU B — nạp vào CSDL DEV (SAU KHI đã áp migration §1.1; đổi mật khẩu đúng dev):
$env:DATABASE_URL='postgresql://motcua:<mật khẩu dev>@localhost:5433/motcua?schema=public'
npm run chatbot:ingest
```

Kết quả tham chiếu (chạy trên CSDL TEST, không có khoá Gemini):
tài liệu mới/cập nhật 67, bỏ qua 10; 77/77 nạp thành công READY, 333 đoạn trích;
2 tệp `.xls` bỏ qua; khớp biểu mẫu ↔ loại đơn (bảng `backend/src/modules/chatbot/form-map.json`).

Chấm điểm truy xuất (3 chỉ số: bám-tên-tài liệu / tự nhiên / ngoài-phạm-vi):

```powershell
# CSDL TEST:
$env:DATABASE_URL='postgresql://motcua:motcua@localhost:5434/motcua_test?schema=public'
npm run chatbot:eval
# CSDL DEV: đổi DATABASE_URL sang dev rồi chạy lại lệnh trên
```

---

## 4. Kiểm thử tay 8 bước

Dùng tài khoản demo (mật khẩu `demo1234`): sinh viên — mã số `SINH_VIEN` trong seed
(ví dụ `20211234`), Phòng Đào tạo `PDT001`, admin `admin`.

1. **Hỏi tri thức** — vào tab Trợ lý ảo, hỏi *“xin cấp bảng điểm cần gì?”*:
   nhận câu trả lời trích nguồn (tên tài liệu + nút tải biểu mẫu).
2. **Tra cứu đơn của mình** — tạo 1 bản nháp, hỏi *“tra cứu trạng thái MC-2026-000xxx”*:
   chatbot đọc đúng mã + nút “Mở hồ sơ”.
3. **Chống IDOR** — dùng người dùng khác hỏi cùng mã trên → chatbot trả “không tìm thấy
   trong danh sách đơn của bạn”, không tiết lộ trạng thái của người khác.
4. **Đề xuất bản nháp** — hỏi *“giúp em làm đơn có mã rt_dbt”* (mã loại đơn CÓ SẴN trong seed:
   `rt_dbt` — Đơn xin cấp bảng điểm; xem danh sách mã tại `/api/v1/request-types`):
   nhận thẻ đề xuất với trường từ biểu mẫu; bấm **Tạo bản nháp** → hệ thống tạo đơn
   `MC-` mới ở trang *Hồ sơ của tôi* (trạng thái NHÁP, chưa nộp); bấm lần hai → thông báo đã thực hiện.
5. **Chuyển cán bộ** — hỏi câu ngoài tri thức, bấm nút chuyển cán bộ (hoặc tự soạn):
   mã `CH-2026-NNNNNN` được sinh; **câu thứ 6 trong ngày** → từ chối 429.
6. **Cán bộ trả lời** — đăng nhập `PDT001`, trang *Câu hỏi chatbot*: thấy câu mới,
   trả lời → sinh viên nhận thông báo; bấm đưa vào FAQ → câu hỏi này sau đó được
   chatbot trả lời bằng được (hỏi lại theo bước 6).
7. **Hạn mức chat** — hỏi liên tục trên 15 câu / 10 phút → nhận 429 RATE_LIMITED.
8. **Admin hiệu chỉnh tri thức** — trang *Kiến thức chatbot* (Admin):
   thêm tài liệu TEXT, chờ READY rồi hỏi lại được; TẮT tài liệu → câu hỏi về nó
   trả lời “chưa tìm thấy” + nút chuyển cán bộ; XÓA → mất hẳn.

---

## 5. Biết lỗi thường gặp

| Hiện tượng | Nguyên nhân | Xử lý |
| --- | --- | --- |
| Chat chỉ trả “tra cứu nhanh” (SEARCH_ONLY) | Không có `GEMINI_API_KEY` hoặc gọi mô hình lỗi/429 | Thêm khoá vào `backend/.env`, khởi động lại |
| Trả lời “chưa tìm thấy” dù tài liệu có | Tài liệu đang DISABLED, hoặc chưa chạy `chatbot:ingest` | Check trang tri thức, chạy ingest, bấm “Tải lại chỉ mục” |
| Không tạo được bản nháp từ chatbot | Mã loại đơn trong đề xuất đã ngừng nhận hồ sơ | Kiểm tra `request_types.hoatDong` của mã trong đề xuất |
| 429 khi gửi câu hỏi handoff | Trả đủ 5 câu/ngày | Chờ qua ngày, hoặc tăng `CHAT_HANDOFF_PER_DAY` trong env |
| Embedding cũ/không khớp | Đã đổi khoá/mô hình sau khi ingest | Chạy lại `npm run chatbot:ingest` để nạp embedding mới |
