# QUYẾT ĐỊNH THIẾT KẾ — Cổng Một cửa điện tử TBU

Ghi lại các quyết định đã chốt giữa chủ dự án và nhóm phát triển. Mọi thay đổi sau này
phải cập nhật tại đây.

---

## Nhóm A — Ba quyết định nền tảng (đã chốt)

### A1. Phong bì phản hồi thống nhất

Mọi endpoint trả **JSON** đều dùng:

- Thành công đối tượng đơn: `{ "success": true, "data": <T> }`
- Thành công danh sách phân trang: `{ "success": true, "data": [<T>], "meta": { "page", "pageSize", "total" } }`
  (frontend tự suy ra `totalPages = ceil(total / pageSize)`)
- Lỗi: **HTTP status đúng** + `{ "success": false, "error": { "code", "message", "details" } }`

**Ngoại lệ — KHÔNG bọc phong bì** (đúng 3 endpoint):

| Endpoint | Kiểu |
| --- | --- |
| `GET /files/{fileToken}` | tệp nhị phân PDF/HTML |
| `GET /notifications/stream` | `text/event-stream` |
| `POST /chat/stream` | `text/event-stream` |

Các endpoint ngoại lệ **vẫn** trả phong bì lỗi với HTTP status đúng khi có lỗi.

- Mã lỗi nghiệp vụ là **chuỗi**, giữ nguyên: `OTP_EXPIRED`, `OTP_LOCKED`, `OTP_INVALID`,
  `INVALID_TRANSITION`, `FORBIDDEN_SCOPE`, `VALIDATION_ERROR`, `NOT_FOUND`, `DUPLICATE_ACTION`
  (và các mã mở rộng `ALREADY_PROCESSED`, `MISSING_ATTACHMENT`, `DOCUMENT_REVOKED`, `UNAUTHORIZED`).
- `chiTiet` của bản mock được ánh xạ sang `error.details` tại **một chỗ duy nhất** trong
  `frontend/src/services/http/client.ts`; không rải việc ánh xạ ra component.
- Mock service phải trả **cùng hình dạng** để chế độ mock và chế độ thật hành xử giống nhau.

### A2. Khóa UUID nội bộ + mã nghiệp vụ công khai

- Khóa chính/khóa ngoại trong CSDL là **UUID**.
- API trả thêm **mã nghiệp vụ đọc được** cạnh `id`: `Application.maHoSo`, `RequestType.ma`,
  `User.maSo`, `Khoa/PhongBan/Nganh/Lop/KhoaHoc.ma`, `Workflow.ma`, `DocumentTemplate.ma`.
- URL và form chọn dùng **mã nghiệp vụ**; backend tự đổi sang UUID nội bộ.
- Giá trị mock cũ (`rt_gxn`, `k_cntt`…) trở thành giá trị của trường `ma` trong seed.
- Kiểm tra quyền **luôn theo bản ghi**, không tin định danh client gửi lên (chống IDOR).

### A3. Che PII ở máy chủ

- Mọi API **công khai** trả dữ liệu cá nhân đã che ở phía máy chủ:
  họ tên `Nguyễn V** A`, mã số `2021***`.
- **Bỏ** logic che ở client (`maskName`/`maskMssv`) để không che hai lần; client chỉ hiển thị
  chuỗi nhận được.
- API công khai không trả họ tên/MSSV/email/SĐT đầy đủ ở **bất kỳ trường nào**, kể cả trong
  `message` lỗi hay log.
- Có test khẳng định response công khai không chứa dữ liệu đầy đủ.

---

## Nhóm B — Ba quyết định bổ sung (đã chốt, kèm điều kiện)

### B1. "Mã chính, chấp nhận UUID" cho endpoint cần đăng nhập

Các endpoint cần đăng nhập nhận **mã nghiệp vụ** làm dạng chính; backend **cũng** chấp nhận
UUID nội bộ để giảm thay đổi frontend. Kèm **4 điều kiện bắt buộc**:

| # | Điều kiện | Cách thực thi |
| --- | --- | --- |
| (a) | Mã nghiệp vụ không bao giờ có dạng UUID | Ràng buộc + trigger CSDL; Zod kiểm tra khi tạo; nếu khớp regex UUID ⇒ `VALIDATION_ERROR` |
| (b) | Phân quyền theo **bản ghi** tìm được | Sau khi tra cứu theo mã/UUID ⇒ chạy scope-check trên bản ghi, bỏ qua dạng định danh client gửi |
| (c) | Response trả mã nghiệp vụ làm định danh công khai | Mọi DTO ra ngoài kèm `maHoSo`/`ma`/`maSo`; không dùng UUID trong liên kết điều hướng UI |
| (d) | API công khai chỉ nhận token xác thực | `/public/verify/*` chỉ nhận `{token}` hoặc số văn bản; **từ chối** UUID nội bộ |

**Yêu cầu test:** có test IDOR cho **cả hai dạng ID** (mã nghiệp vụ và UUID) — người dùng
khác khoa/lớp/vai trò đều bị `403 FORBIDDEN_SCOPE`.

### B2. Phân biệt ba mã lỗi HTTP 409

| Mã | Ngữ nghĩa | Khi nào trả |
| --- | --- | --- |
| `INVALID_TRANSITION` | Trạng thái **hiện tại** không cho phép hành động | Hồ sơ không ở trạng thái hợp lệ cho thao tác |
| `ALREADY_PROCESSED` | Bước đã có **người khác** xử lý xong | Tranh chấp đồng thời trên cùng bước |
| `DUPLICATE_ACTION` | Cùng `Idempotency-Key` nhưng **nội dung yêu cầu khác** | Khoá đã dùng cho payload khác |

**Quy tắc `Idempotency-Key`:**

- Bắt buộc với mọi **thao tác ghi nghiệp vụ**.
- Gửi lại **đúng** yêu cầu cũ với cùng khoá ⇒ trả lại **kết quả ban đầu** (cùng HTTP status và
  body), **không** báo lỗi, **không** tạo hiệu ứng mới.
- Cùng khoá nhưng nội dung khác ⇒ `409 DUPLICATE_ACTION`.
- Bản ghi khoá lưu tối đa **24 giờ**.

Đã ghi vào `docs/openapi.yaml` (mô tả `info` + mẫu phản hồi `DuplicateAction`,
`AlreadyProcessed`, `InvalidTransition`).

### B3. `exportAs` trả URL có chữ ký

- Trả **URL có chữ ký**, **hết hạn 5 phút**, **gắn với người dùng đã yêu cầu**.
- **Ghi log** mỗi lần tải (bảng `document_downloads`).
- **Không** nhúng nội dung tệp trong JSON (`ExportedFile` chỉ có `ten`, `mime`, `url`, `hetHanLuc`).
- Chế độ mock trả **blob URL** để frontend xử lý đồng nhất với chế độ thật.

---

## Phụ lục — Ánh xạ mã lỗi → HTTP

| Mã | HTTP |
| --- | --- |
| `UNAUTHORIZED` | 401 |
| `FORBIDDEN_SCOPE` | 403 |
| `NOT_FOUND` | 404 |
| `INVALID_TRANSITION` | 409 |
| `ALREADY_PROCESSED` | 409 |
| `DUPLICATE_ACTION` | 409 |
| `VALIDATION_ERROR` | 422 |
| `MISSING_ATTACHMENT` | 422 |
| `OTP_INVALID` | 400 |
| `OTP_EXPIRED` | 410 |
| `DOCUMENT_REVOKED` | 410 |
| `PDF_NOT_READY` | 409 |
| `INVALID_FILE_TOKEN` | 404 |
| `OTP_LOCKED` | 423 |
| `RATE_LIMITED` | 429 (kèm tiêu đề `Retry-After`) |
| `UNKNOWN` | 500 |

---

## Nhóm C — Vận hành & dữ liệu demo (đã chốt)

### C1. Cổng PostgreSQL khi phát triển theo docker-compose

`docker-compose.yml` mặc định ánh xạ **`"5433:5432"`** (host 5433 → container 5432) để không đụng PostgreSQL
cục bộ thường đã chiếm 5432. Vì vậy `DATABASE_URL` phát triển mặc định dùng cổng **5433**.
Nếu 5433 trùng dịch vụ khác, đổi ánh xạ và CSDL test sang cổng còn trống, ví dụ `5435`.

```
postgresql://motcua:motcua@localhost:5433/motcua?schema=public
```

**Cách đổi cổng:** sửa `ports` trong `docker-compose.yml` và `DATABASE_URL` trong `backend/.env`
cho khớp — chỉ là thay đổi cấu hình, không cần sửa migration hay mã nguồn. Trên máy chủ thật, đặt
`DATABASE_URL` qua biến môi trường/bí mật. Chi tiết: `docs/QUY_TRINH_VAN_HANH.md`.

### C2. Mã ngành: `ma` giữ giá trị mock, thêm `ma_chinh_thuc`

- `majors.ma` giữ mã cũ của mock (`n_cntt`, `n_khmt`…) để tra cứu ổn định.
- Thêm cột **`majors.ma_chinh_thuc`** (nullable, **duy nhất khi có giá trị**) lưu mã ngành chính thức
  của Bộ GD&ĐT (ví dụ `7480201`). Seed điền sẵn cho 10 ngành.
- API trả thêm trường `maChinhThuc` trong schema `Nganh` (và `NganhInput` khi tạo/sửa).

### C3. Workflow và mẫu văn bản

Giữ `ma` sẵn có (`WF-01`, `MVT-GXN`). Hai bảng này **đã có** ràng buộc duy nhất
(`workflow_definitions` duy nhất theo `(ma, version)`; `document_templates` duy nhất theo `ma`)
và **đã có** ràng buộc `ma` không được có định dạng UUID như các bảng khác.

### C4. Dữ liệu demo

- Mọi bản ghi do seed tạo được đánh dấu **`is_demo = true`**; dữ liệu thật mặc định `false`.
- Xóa gọn: `npm run demo:purge` (chạy `prisma/purge-demo.sql`).
- `prisma/seed.ts` **từ chối chạy khi `NODE_ENV=production`**.
- Mật khẩu tài khoản demo được băm bcrypt; danh sách tài khoản demo ghi trong `README.md` (chỉ dev).
- `ma_bam_sha256`, `token_xac_thuc`, `ma_bam`/`ma_chu_ky` của dữ liệu demo là giá trị tạm,
  **không dùng ở production** — Giai đoạn 4/5 sẽ sinh giá trị thật.

---

## Nhóm D — Quyết định khi hiện thực backend (Giai đoạn 3, đã chốt)

### D1. `Idempotency-Key` bắt buộc cho thao tác ghi

- Bắt buộc với `POST`, `PUT`, `PATCH` nghiệp vụ (kể cả `POST /catalog/*`).
- **Không** bắt buộc với `DELETE` (vốn đã idempotent: gọi lần hai → `NOT_FOUND`).
- Thiếu tiêu đề → `VALIDATION_ERROR` (422), `details.truongThieu = ['idempotency-key']`.
- Khóa lưu **24 giờ**; gửi lại y hệt (cùng khóa + cùng nội dung) → trả lại nguyên kết quả cũ kèm
  tiêu đề `idempotency-replayed: true`. Cùng khóa nhưng **khác nội dung/đường dẫn** →
  `DUPLICATE_ACTION` (409).
- Khi lỗi nghiệp vụ (ngoài 2xx), chỗ giữ khóa được **nhả** để lần gửi sau được xử lý lại.

**Danh sách chính xác các endpoint bắt buộc khóa** (nhóm `idempotent()` trong mã):

| Nhóm | Endpoint |
| --- | --- |
| Hồ sơ | `POST /applications`, `PUT /applications/{ma}`, `POST /applications/{ma}/submit`, `POST /applications/{ma}/cancel`, `POST /applications/{ma}/supplement` |
| Phê duyệt | `POST /approvals/batch`, `POST /approvals/{ma}/approve`, `POST /approvals/{ma}/reject`, `POST /approvals/{ma}/request-supplement` |
| Văn bản | `POST /documents/{id}/revoke` |
| Danh mục | `POST /catalog/*`, `PATCH /catalog/*/{ma}` |

**Cố ý KHÔNG bắt buộc khóa** (đã idempotent tự nhiên hoặc không phải thao tác nghiệp vụ):
`/auth/*`, `POST /otp/send`, `POST /otp/:id/resend`, `POST /notifications/{id}/read`,
`POST /notifications/read-all`, `POST /library/{id}/download`,
`POST /documents/{id}/download-log`, `POST /public/verify/token/{token}/compare`
(điểm công khai, không có phiên đăng nhập → không thể gắn khóa theo người dùng).
Tiêu đề `Idempotency-Key` gửi tới các endpoint này **được bỏ qua an toàn**.


### D2. Che PII cả trong phần chữ của văn bản

A3 yêu cầu phản hồi công khai không chứa họ tên/MSSV đầy đủ. Vì `trichYeu`/`noiDung` của văn bản
có thể chèn họ tên và MSSV, API công khai **thay thế ngay trong chuỗi** bằng dạng đã che
(`scrubText` trong `src/lib/mask.ts`), không chỉ che ở trường `sinhVien`.

### D3. Bộ đếm OTP ghi ngoài transaction nghiệp vụ

Lượt nhập sai OTP được ghi bằng kết nối riêng (không nằm trong transaction phê duyệt). Nếu ghi
trong transaction, lỗi `OTP_INVALID` sẽ rollback và bộ đếm **không bao giờ tăng** → mất tác dụng
chống dò mã. Đây là sửa lỗi phát hiện qua ca kiểm thử OTP.

### D4. `maHoSo` sinh ngay khi tạo nháp

`Application.maHoSo` **luôn** có giá trị, sinh ở bước tạo bản nháp bằng `next_ma_ho_so()`
(không đợi tới lúc nộp). Bản nháp có tiêu thụ số thứ tự.

### D5. `devOtp` chỉ ngoài production

`POST /otp/send` và `POST /otp/:id/resend` trả thêm `devOtp` **chỉ khi `NODE_ENV !== 'production'`**.
DB chỉ lưu băm OTP. Không bao giờ trả `devOtp` ở production.

### D6. Đăng nhập không phân biệt hoa/thường với mã số

`POST /auth/login` so khớp `maSo` **không phân biệt hoa thường** (`CV001` = `cv001`), giống cách xử
lý với `email`. Mã số vẫn duy nhất nên không có khả năng nhập nhằng.

### D7. "Chiếm" bước phê duyệt nguyên tử

`ALREADY_PROCESSED` được hiện thực bằng `updateMany` có điều kiện (`trangThai IN (PENDING,
IN_PROGRESS)`) ngay trong transaction: nếu người khác vừa xử lý, số bản ghi khớp = 0 → 409.
Kiểm tra "bước đã xử lý" được ưu tiên **trước** kiểm tra vai trò để trả đúng mã lỗi.

### D8. Lọc hộp thư chờ duyệt bằng bộ nhớ

Điều kiện `step_instances.step_order = applications.current_step_order` không biểu diễn được bằng
Prisma, nên `/approvals/pending` lọc **trong bộ nhớ** sau khi truy vấn theo phạm vi. Chấp nhận được
ở quy mô hiện tại; khi lớn cần thêm cột `current_step_role` (TODO).

### D9. Phạm vi hiện thực Giai đoạn 3

Đã hiện thực **83/112** thao tác trong `docs/openapi.yaml`. 29 thao tác **hoãn sang Giai đoạn 3b/5/6/7**:
quản lý `templates`, `delegations`, tạo/sửa/xoá `request-types`, `workflows`, `users` (gồm
`reset-password`), `documents/{id}/export`, `documents/report*`, `files/{fileToken}`,
`notifications/stream`, `chat/*`.

### D10. Soft delete — KHÔNG tái sử dụng mã trong cùng bảng

**Quyết định:** Mã nghiệp vụ (`ma`, `maHoSo`, `maSo`) của bản ghi đã xóa mềm (`deleted_at IS NOT NULL`) **KHÔNG được tái sử dụng** trong cùng bảng.

**Lý do:**
- Ràng buộc `UNIQUE` trên cột `ma` áp dụng cả cho bản ghi đã xóa mềm → thử tạo lại cùng mã sẽ vi phạm UNIQUE và bị cơ sở dữ liệu từ chối.
- Tái sử dụng mã gây nhầm lẫn trong audit log và lịch sử hồ sơ (bản ghi cũ và mới cùng mã).
- Nhất quán với nguyên tắc "append-only" của audit trail.

**Thực thi:**
- Ràng buộc UNIQUE trên các cột `ma`/`ma_so`/`ma_ho_so` đã có trong schema — bao phủ cả bản ghi xóa mềm.
- Nếu cần "mở lại" một loại hồ sơ đã ngừng: dùng trạng thái riêng hoặc tạo bản ghi mới với mã **khác**.
- Có test kiểm tra hành vi này tại `backend/tests/db/supplemental-2b.test.ts`.

**Áp dụng với:** `faculties`, `departments`, `majors`, `classes`, `request_types`, `workflows`, `document_templates`, `users` (trường `ma_so`).

---

## Nhóm E — Quyết định Bước 1: Lõi Workflow Engine (đã chốt)

### E1 (Q1). Sửa các ca kiểm thử lõi đang đỏ

Bốn ca trong `backend/tests/core/*` đỏ vì **dữ liệu/tham số sai trong chính tệp kiểm thử**, không phải
lỗi nghiệp vụ. Cách xử lý: **chỉ sửa tệp kiểm thử** (dùng `maSo` có thật trong seed như `20211234`
thay vì mã bịa `sv001`; sửa đường dẫn endpoint; đổi kỳ vọng `undefined` → `null` theo phong bì A1;
gắn `Idempotency-Key`; dùng `PUT` đầy đủ trường bắt buộc). Không xoá, không `skip`, không bỏ
assertion. Gộp thành một commit riêng "Sửa test lõi đỏ" TRƯỚC Phần B.

Nếu sau khi sửa tệp kiểm thử mà ca vẫn đỏ vì **lỗi thật ở mã nghiệp vụ**: KHÔNG sửa mã nghiệp vụ
trong commit đó; ghi vào mục "Lỗi thật phát hiện" của báo cáo và để ca đó đỏ **có chú thích rõ**.
(Xem `docs/BAO_CAO_BUOC1.md`.)

### E2 (Q2). Khoá ký HMAC — từ chối khởi động khi thiếu cấu hình

- Khoá mặc định **CHỈ-DÙNG-DEV** (`DEV_HMAC_SECRET`) chỉ được dùng khi `NODE_ENV` **đúng bằng**
  `development` hoặc `test` (danh sách cho phép `DEV_ONLY_ENVS`). Khi dùng, máy chủ in cảnh báo ra `stderr`.
- `NODE_ENV` **chưa đặt** hoặc mang giá trị khác (`production`, `staging`…) mà **thiếu**
  `SIGNATURE_HMAC_SECRET` ⇒ ứng dụng **TỪ CHỐI KHỞI ĐỘNG** (`assertSignatureSecret()` ném lỗi, được
  gọi trong `src/server.ts` cùng `assertProductionSecrets()`).
- `NODE_ENV` **bỏ giá trị mặc định** trong schema (`z.string().optional()`): chưa đặt ≠ "development".
  Mọi giá trị đều được chấp nhận để không chặn oan triển khai.
- Hàm kiểm tra thuần `signatureSecretProblem(nodeEnv, provider, hmacSecret)` để dễ kiểm thử.
- Có test cho: `production` thiếu khoá và `NODE_ENV` chưa đặt thiếu khoá, cả hai đều từ chối khởi động.

### E3 (Q3). Lệch sequence mã hồ sơ

- **Nguyên nhân gốc:** `backend/prisma/seed.ts` chèn mã hồ sơ **viết tay** (`MC-2026-000120`… từ
  `prisma/seed-data.json`) mà không đẩy `application_code_seq`; thêm nữa `TRUNCATE … RESTART IDENTITY`
  (seed.ts, dòng ~213) và `setval(..., 1, false)` khi đổi năm (migration `20261017010000`) làm sequence tụt lại.
- **Sửa gốc (chỉ THÊM, bằng migration mới `20261026010000_sync_ma_ho_so_sequence`):** hàm dùng chung
  `sync_ma_ho_so_sequence(nam)` đặt sequence = max mã hồ sơ của năm đó. Hàm này được gọi ở **cuối seed**,
  ở **bước chuẩn bị test** (`tests/global-setup.ts`) và **sau khi khôi phục sao lưu**
  (`tests/db/backup-restore.test.ts`).
- **Bảo vệ:** thêm ca kiểm thử khẳng định với mọi năm `sequence ≥ max mã hồ sơ` của năm đó và chèn 5
  mã mới không trùng.
- CSDL dev chỉ được **SELECT** để kiểm tra (không sửa). Nếu dev lệch thì chỉ ghi báo cáo.

---

## Nhóm F — Quyết định Trợ lý ảo chatbot (Giai đoạn chatbot, đã chốt)

### F1 (Q1). Vị trí mã + kiến trúc chung

- Toàn bộ mã chatbot nằm ở `backend/src/modules/chatbot/` và `frontend/src/features/chatbot/`;
  cấu hình `CHAT_*` trong `backend/src/config/env.ts`; migration **chỉ bổ sung** bảng:
  `knowledge_documents`, `knowledge_chunks`, `chat_feedback`, `chat_handoffs` + cột nullable
  của `chat_messages` (`hanh_dong`, `che_do`, `mo_hinh`, `thoi_gian_ms`, `nguoi_dung_id`) và `chat_sessions`.
- Không sửa migration cũ, không đổi bảng nghiệp vụ sẵn có.
- Migration chỉ áp dụng cho **CSDL TEST** (`localhost:5434/motcua_test`) trong giai đoạn phát triển;
  lệnh áp cho dev nằm trong `docs/CHATBOT_HUONG_DAN.md`.

### F2 (Q2). Nhà cung cấp mô hình

- Interface `LLMProvider { generate(), embed() }`; cài đặt `GeminiProvider` (REST Generative
  Language API, khoá **chỉ** đọc từ `GEMINI_API_KEY` trong `backend/.env`) và `FakeProvider`
  (không mạng, dùng cho kiểm thử). Thiếu khoá / lỗi / 429 →caller suy giảm **SEARCH_ONLY**,
  không để lỗi trần trụi ra giao diện. Không có `VITE_GEMINI_API_KEY` — khoá không bao giờ ra frontend.
- Mô hình (cập nhật Việc 5): sinh văn bản `GEMINI_MODEL=gemini-2.5-flash`; embedding
  **mặc định `GEMINI_EMBED_MODEL=gemini-embedding-001`**. Lúc khởi động có khoá: kiểm
  tra cả 2 tên mô hình bằng cách liệt kê mô hình (`warnIfModelMissing`) — sai tên chỉ
  **log cảnh báo + suy giảm an toàn** (không embedding, không sập). Mỗi chunk có vector
  ghi kèm **tên mô hình + số chiều** (`knowledge_chunks.mo_hinh_embedding`,
  `so_chieu_embedding`); đổi mô hình ⇒ script nạp phát hiện embedding cũ và bắt
  buộc `chatbot:ingest --force` (tự chặn khi không có khoá). Vector hiện có trên
  CSDL TEST là vector giả 32 chiều từ `FakeProvider` (seed kiểm thử) — phải nạp lại
  bằng khoá thật trước khi đám product.

### F3 (Q3). Truy xuất — không pgvector

- Quyết định: **KHÔNG dùng pgvector**. Embedding lưu `jsonb` (`knowledge_chunks.embedding`);
  tìm kiếm lai BM25 tự cài + cosine vector, hợp ứng viên bằng
  RRF (chọn top từng phía), xếp hạng cuối theo **điểm tổng hợp** trong [0,1]:
  điểm từ-khóa là **độ phủ từ khóa hữu ích có trọng số IDF** (tuyệt đối, không
  chuẩn hóa theo max; F3 cập nhật Việc 3, thay công thức cũ BM25×0.85);
  0.6×phủ-từ-khóa + 0.4×cosine khi có cả hai; ngưỡng `CHAT_MIN_SCORE=0.6`
  so với điểm tuyệt đối này nên câu ngoài phạm vi không đạt ngưỡng chỉ nhờ
  xếp đầu.
- Chỉ mục truy xuất nạp **trong bộ nhớ** từ CSDL (`reloadKnowledgeIndex()`), nạp lại khi
  thêm/xóa/bật-tắt tài liệu; tự nạp khi lần gọi đầu.
- Chống bịa: câu trả lời chỉ dựa trên `<<NGUỒN>>` + `<<KẾT QUẢ CÔNG CỤ>>`; khi `can_answer=false`
  HOẶC điểm truy xuất đầu < `CHAT_MIN_SCORE` (mặc định 0.6) mà không có kết quả công cụ →
  câu trả lời chuẩn `"Tôi chưa tìm thấy thông tin này trong tài liệu của trường."` + nút
  `OFFER_HANDOFF`, **bất chấp** chữ của mô hình.

### F4 (Q4). Phân quyền & hoạt động theo vai trò

- Chat: mọi vai trò đăng nhập; công cụ tra cứu đơn **chỉ SINH_VIEN** (cố vấn/khác → thông báo từ chối).
- Cán bộ: `PHONG_DAO_TAO`, `ADMIN` — trang tri thức, hộp thư handoff, thống kê; `CO_VAN`/`TRUONG_KHOA` 403.
- Handoff tạo thông báo cho **toàn bộ** `PHONG_DAO_TAO` và trả lời sinh viên bằng thông báo trong ứng dụng.

### F5 (Q5). Công cụ — chỉ đọc hoặc đề xuất, danh tính từ token

- 4 công cụ: `get_my_applications`, `get_application_status`, `suggest_request_types`,
  `propose_draft`. Tất cả CHỈ ĐỌC hoặc trả **đề xuất**; không hề ghi dữ liệu.
- Danh tính LUÔN lấy từ token (`ctx.user`); tham số `userId` do mô hình đưa ra bị zod loại bỏ
  (test "userId lạ bị loại"); đơn của người khác trả "không tìm thấy" (chống IDOR).

### F6 (Q6). Riêng tư

- `maskPii(text, profile)` che họ tên/mã số/email/SĐT/ngày sinh + CCCD 12 số/regex trước khi
  **mọi** chuỗi vào prompt mô hình (câu hỏi, lịch sử, nguồn, kết quả công cụ).
- Kết quả công cụ gửi mô hình chỉ gồm mã hồ sơ, tên loại đơn, trạng thái, bước, ngày — không tên/MSSV.

### F7 (Q7). Ghi dữ liệu — hành động server dựng + xác nhận rõ

- Mô hình KHÔNG tạo đơn trực tiếp; chỉ đề xuất `DRAFT_PROPOSAL` (từ `propose_draft`).
- Hành động server dựng trong `chat_messages.hanh_dong` kèm `{ id, expiresAt (24h), daDung }`;
  xác nhận qua `POST /chat/actions/:actionId/confirm` → tạo bản nháp `MC-YYYY-NNNNNN`
  (dùng lại `createDraft` của module applications), ghi audit `CHATBOT_DRAFT_CONFIRM`.
- Idempotent: xác nhận lần hai → `409 DUPLICATE_ACTION`; hết hạn → 422; người khác → 404.
- Hạn mức: `CHAT_HANDOFF_PER_DAY` (5/ngày) — câu thứ 6 → 429.

### F8 (Q8). Hậu xử lý chữ mô hình — URL/hành động do server dựng

- Câu trả lời được cắt URL lạ (`stripForeignUrls`); mọi liên kết/nút
  (`OPEN_FORM`, `DOWNLOAD_FORM`, `OPEN_APPLICATION`, `DRAFT_PROPOSAL`, `OFFER_HANDOFF`)
  do server dựng từ dữ liệu thật (thư viện biểu mẫu, đơn của chính người dùng).
- Đề xuất loại đơn chỉ khớp tại 9/77 tài liệu có loại đơn tương ứng kiến nghị —
  bảng đối chiếu nằm trong `backend/src/modules/chatbot/form-map.json`.

### F9 (Q9). Bảng cấm — những gì chatbot KHÔNG làm

- KHÔNG: thu/ghi thanh toán; tự nộp đơn (chỉ tạo bản nháp sau xác nhận + sinh viên nộp);
  chấm bang/có quyền duyệt; quản lý tài khoản/khoá người dùng; chẩn đoán y tế/học tập;
  cung cấp thông tin cá nhân của người khác.
- Mọi câu hỏi ngoài phạm vi tra cứu thủ tục/tri thức trường → từ chối ngắn + gợi ý handoff.

### F10. Hạn mức riêng của chat (ngoài hạn mức chung của API)

- `CHAT_USER_PER_10MIN` (mặc định 15 lượt/10 phút, đếm trên tin nhắn USER thật trong CSDL),
  `CHAT_USER_PER_DAY` (80), `CHAT_GLOBAL_PER_DAY` (1000), `CHAT_HANDOFF_PER_DAY` (5),
  `CHAT_MIN_SCORE` (0.6), `CHAT_RETENTION_DAYS` (90). Vượt hạn mức → `429 RATE_LIMITED` + `Retry-After`.

### F11. Bộ nhớ đệm câu trả lời

- Chỉ cache khi: câu ≥ 6 ký tự khóa, KHÔNG có dãy 6 số liên tiếp (tránh PII-adjacent),
  KHÔNG có kết quả công cụ cá nhân, mode LLM và KHÔNG phải "chưa tìm thấy".
  Khoá = câu hỏi chuẩn hoá; TTL 24 giờ; lượt 2 ghi `moHinh='cache'` kèm nút handoff.

---

## Nhóm G — Triển khai serverless Vercel (đã chốt)

### G1. Hai dự án riêng

- Backend: Root Directory `backend`; frontend: Root Directory `frontend`; hai dự án cùng repository.
- Frontend dùng `VITE_API_URL=https://<miền-backend>/api/v1`; backend bật CORS theo
  `CORS_ORIGINS` và các miền không liệt kê không nhận header CORS.

### G2. CSDL PostgreSQL

- Khuyến nghị Neon. Runtime Vercel dùng chuỗi qua pooler với
  `?sslmode=require&pgbouncer=true&connection_limit=1`.
- Migration deploy và seed demo chạy từ máy người dùng bằng chuỗi trực tiếp, không chạy trong build.
- Không sửa migration cũ; thêm binary target `rhel-openssl-3.0.x` cho Prisma.

### G3. Lưu trữ

- `STORAGE_DRIVER=local` giữ hành vi Docker/local.
- `STORAGE_DRIVER=s3` dùng `S3StorageProvider`; bucket riêng tư, URL tải chỉ phát qua file token có
  thời hạn và không công khai bucket.
- 77 biểu mẫu hiện nằm trong `frontend/public/tai-lieu/`; production phục vụ tệp tĩnh từ frontend.

### G4. Cron và tác vụ nền

- `process.env.VERCEL` tắt interval của SLA, cleanup và retention.
- Endpoint `POST/GET /api/v1/internal/cron/daily` yêu cầu `Authorization: Bearer <CRON_SECRET>`;
  thiếu secret trả 404. Cron mặc định chạy một lần/ngày lúc 20:00 UTC.

### G5. Upload

- Local giữ giới hạn hiện tại 5MB.
- Vercel mặc định 4MB thông qua `MAX_UPLOAD_MB=4`; có thể đặt biến rõ ràng nhưng không vượt 4MB.

### G6. Dịch vụ bên ngoài đã chốt cho tài liệu triển khai

- Neon được khuyến nghị làm PostgreSQL serverless vì có chuỗi pooled cho runtime và chuỗi direct cho migration.
- Cloudflare R2 được ưu tiên làm kho S3 riêng tư vì cung cấp endpoint S3 tương thích và quyền token giới hạn bucket.
- Brevo được dùng làm ví dụ SMTP cho OTP vì có gói email thấp và hỗ trợ SMTP.
- Chọn dịch vụ ngoài là quyết định vận hành; nhà trường có thể thay bằng PostgreSQL, S3-compatible storage hoặc SMTP do CNTT cung cấp.

### G7. Gói Hobby

- Tài liệu triển khai mô tả Hobby là gói cá nhân phi thương mại và người vận hành phải tự kiểm tra điều khoản hiện hành.
- Không tự khẳng định mọi giới hạn miễn phí vì Vercel có thể thay đổi gói.
- Được kiểm tra ngày 7/12/2026: cron Vercel theo tài liệu một lần/ngày cho cấu hình gói miễn phí.

### G8. Cron và SLA

- Cron chạy một lần/ngày lúc `20:00 UTC`, tương đương `03:00 giờ Việt Nam`.
- Hobby không cần cron dày hơn; gói trả phí có thể đổi lịch nếu quy trình cần độ chính xác cao hơn.
- Cron chỉ chạy được khi `CRON_SECRET` khớp bearer token.

