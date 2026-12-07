import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { S3Client, HeadBucketCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import nodemailer from 'nodemailer'

type Result = { name: string; ok: boolean; detail: string }
const args = process.argv.slice(2)
const envFileIndex = args.indexOf('--env-file')
const envFile = envFileIndex >= 0 ? args[envFileIndex + 1] : undefined
const boQuaKetNoi = args.includes('--bo-qua-ket-noi')
const kiemTraGhi = args.includes('--kiem-tra-ghi')

if (envFile) {
  const { config } = await import('dotenv')
  const result = config({ path: resolve(envFile), override: true })
  if (result.error) {
    console.error(`FAIL | env-file | Không đọc được tệp: ${envFile}`)
    process.exit(2)
  }
}

const [
  envModule,
  prismaModule,
] = await Promise.all([
  import('../src/config/env'),
  import('../src/lib/prisma'),
])

const results: Result[] = []
function add(name: string, ok: boolean, detail: string): void {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name} | ${detail}`)
}

function present(name: string): boolean {
  return typeof process.env[name] === 'string' && process.env[name]!.length > 0
}

try {
  envModule.assertProductionSecrets()
  envModule.assertSignatureSecret()
  add('Luật production của ứng dụng', true, 'Các kiểm tra bí mật, CORS, PUBLIC_DOMAIN, S3, OTP và quick login hợp lệ.')
} catch (error) {
  add('Luật production của ứng dụng', false, String((error as Error).message))
}

const db = process.env.DATABASE_URL ?? ''
const dbUrlOk = /^postgres(ql)?:\/\//i.test(db)
const sslOk = db.includes('sslmode=require')
const poolerOk = db.includes('pgbouncer=true') && db.includes('connection_limit=')
add('DATABASE_URL định dạng', dbUrlOk, dbUrlOk ? 'Chuỗi PostgreSQL hợp lệ; giá trị bí mật đã che.' : 'Thiếu chuỗi PostgreSQL.')
add('DATABASE_URL TLS pooler', sslOk && poolerOk, sslOk && poolerOk
  ? 'Có sslmode=require, pgbouncer=true và connection_limit.'
  : 'Cảnh báo: thiếu sslmode=require hoặc tham số pooler; pooler chỉ dùng runtime.')
add('DATABASE_URL không localhost', !!db && !/localhost|127\.0\.0\.1|::1/i.test(db), 'Host không phải localhost.')

const cors = (process.env.CORS_ORIGINS ?? '').split(',').map((v) => v.trim()).filter(Boolean)
const corsOk = cors.length > 0 && cors.every((v) => v.startsWith('https://') && !v.endsWith('/')) && !cors.includes('*')
add('CORS_ORIGINS', corsOk, corsOk ? 'Mỗi miền là HTTPS và không có dấu / cuối.' : 'Phải là danh sách HTTPS, không "*", không "/" cuối.')

const publicDomain = process.env.PUBLIC_DOMAIN ?? ''
const domainOk = publicDomain.startsWith('https://') && !publicDomain.endsWith('/') && cors.includes(publicDomain)
add('PUBLIC_DOMAIN khớp CORS', domainOk, domainOk ? 'Miền công khai khớp một origin CORS.' : 'PUBLIC_DOMAIN phải là HTTPS và có trong CORS_ORIGINS.')

const jwt = process.env.JWT_SECRET ?? ''
const hmac = process.env.SIGNATURE_HMAC_SECRET ?? ''
const cron = process.env.CRON_SECRET ?? ''
add('Độ dài secret', jwt.length >= 48 && hmac.length >= 48 && cron.length >= 40,
  `JWT_LENGTH=${jwt.length}, SIGNATURE_LENGTH=${hmac.length}, CRON_LENGTH=${cron.length}`)

const devValues = [
  'dev-only-secret-khong-dung-o-production-0123456789',
  'dev-only-hmac-secret-doi-o-production-0123456789',
]
add('Secret không trùng mặc định dev', !devValues.includes(jwt) && !devValues.includes(hmac),
  'Không trùng giá trị bí mật dev đã biết.')

add('STORAGE_DRIVER', process.env.STORAGE_DRIVER === 's3', 'Phải là s3 cho production Vercel.')
if (process.env.STORAGE_DRIVER === 's3') {
  const s3Names = ['S3_ENDPOINT', 'S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']
  const missing = s3Names.filter((name) => !present(name))
  add('Biến S3', missing.length === 0, missing.length ? `Thiếu: ${missing.join(', ')}` : 'Đủ tên biến bắt buộc.')
}

const smtpNeeded = process.env.OTP_CHANNEL === 'EMAIL'
if (smtpNeeded) {
  const missing = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'].filter((name) => !present(name))
  add('Cấu hình SMTP', missing.length === 0, missing.length ? `Thiếu: ${missing.join(', ')}` : 'Đủ tên biến SMTP.')
}
add('OTP production', process.env.OTP_CHANNEL === 'EMAIL' || process.env.OTP_CHANNEL === 'SMS',
  'OTP_CHANNEL phải là EMAIL hoặc SMS.')

const maxUpload = Number(process.env.MAX_UPLOAD_MB ?? '5')
add('MAX_UPLOAD_MB <= 4', maxUpload > 0 && maxUpload <= 4, `Giá trị hiện tại: ${maxUpload}.`)
add('ENABLE_QUICK_LOGIN=false', process.env.ENABLE_QUICK_LOGIN !== 'true', 'Đăng nhập nhanh phải tắt.')
add('CRON_SECRET có mặt', cron.length >= 40, cron ? `Độ dài ${cron.length} ký tự.` : 'Thiếu CRON_SECRET.')

if (!boQuaKetNoi) {
  try {
    await prismaModule.prisma.$queryRaw`SELECT 1`
    const migrations = await prismaModule.prisma.$queryRawUnsafe<{ count: bigint }[]>(
      'SELECT COUNT(*)::int AS count FROM _prisma_migrations',
    )
    add('Kết nối CSDL', true, `SELECT 1 thành công; migration records=${migrations[0]?.count ?? 'không đọc được'}.`)
  } catch (error) {
    add('Kết nối CSDL', false, 'Không thể kết nối hoặc thiếu bảng _prisma_migrations.')
  }

  if (process.env.STORAGE_DRIVER === 's3') {
    try {
      const s3 = new S3Client({
        region: process.env.S3_REGION,
        endpoint: process.env.S3_ENDPOINT,
        forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
        credentials: present('S3_ACCESS_KEY_ID') && present('S3_SECRET_ACCESS_KEY')
          ? { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! }
          : undefined,
      })
      await s3.send(new HeadBucketCommand({ Bucket: process.env.S3_BUCKET }))
      add('Kho S3 HeadBucket', true, 'Bucket truy cập được.')
      if (kiemTraGhi) {
        const key = `kiem-tra/predeploy-${Date.now()}.txt`
        await s3.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: 'kiem-tra-vercel' }))
        await s3.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }))
        add('Kho S3 ghi/xóa thử', true, 'Đã ghi rồi xóa đối tượng tạm.')
      }
    } catch {
      add('Kho S3', false, 'HeadBucket thất bại; không in khóa truy cập.')
    }
  }

  if (smtpNeeded) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? '587'),
        secure: Number(process.env.SMTP_PORT ?? '587') === 465,
        auth: present('SMTP_USER') && present('SMTP_PASS')
          ? { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! }
          : undefined,
      })
      await transporter.verify()
      add('SMTP verify', true, 'Máy chủ SMTP xác nhận đăng nhập.')
    } catch {
      add('SMTP verify', false, 'Không xác minh được SMTP; không gửi thư.')
    }
  }

  if (process.env.GEMINI_API_KEY) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}&pageSize=1`
      const response = await fetch(url)
      add('Gemini API', response.ok, response.ok ? 'Liệt kê mô hình thành công.' : `Phản hồi HTTP ${response.status}.`)
    } catch {
      add('Gemini API', false, 'Không gọi được API Gemini.')
    }
  } else {
    add('Gemini API', false, 'GEMINI_API_KEY không có; chatbot dùng chế độ từ khóa nếu được chấp nhận.')
  }
}

try {
  await prismaModule.prisma.$disconnect()
} catch {}

const failed = results.filter((r) => !r.ok)
console.log(`TỔNG KẾT | PASS=${results.length - failed.length} FAIL=${failed.length}`)
process.exitCode = failed.length ? 1 : 0
