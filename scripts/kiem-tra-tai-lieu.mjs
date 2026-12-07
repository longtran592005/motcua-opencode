import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const docPath = path.join(root, 'docs', 'TRIEN_KHAI_VERCEL.md')
const envTs = fs.readFileSync(path.join(root, 'backend', 'src', 'config', 'env.ts'), 'utf8')
const backendEnv = fs.readFileSync(path.join(root, 'backend', '.env.example'), 'utf8')
const frontendEnv = fs.readFileSync(path.join(root, 'frontend', '.env.example'), 'utf8')
const backendPackage = JSON.parse(fs.readFileSync(path.join(root, 'backend', 'package.json'), 'utf8'))
const frontendPackage = JSON.parse(fs.readFileSync(path.join(root, 'frontend', 'package.json'), 'utf8'))
const rootPackage = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))

if (!fs.existsSync(docPath)) {
  console.error('FAIL | tài liệu | Không thấy docs/TRIEN_KHAI_VERCEL.md')
  process.exit(1)
}
const doc = fs.readFileSync(docPath, 'utf8')
const envNames = new Set([
  ...Array.from(envTs.matchAll(/^\s{2}([A-Z][A-Z0-9_]*)\s*:/gm), (m) => m[1]),
  ...Array.from(backendEnv.matchAll(/^([A-Z][A-Z0-9_]*)=/gm), (m) => m[1]),
  ...Array.from(frontendEnv.matchAll(/^([A-Z][A-Z0-9_]*)=/gm), (m) => m[1]),
  ...Array.from(frontendEnv.matchAll(/^#\s*([A-Z][A-Z0-9_]*)=/gm), (m) => m[1]),
])

const docsVars = new Set(Array.from(doc.matchAll(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g), (m) => m[0]))
const externalOrEnumNames = new Set([
  'DATABASE_URL_UNPOOLED', 'PGHOST', 'PGHOST_UNPOOLED', 'PGUSER', 'PGDATABASE', 'PGPASSWORD',
  'POSTGRES_USER', 'POSTGRES_PASSWORD', 'POSTGRES_DB',
  'INTERNAL_HMAC', 'RSA_SHA256', 'SEARCH_ONLY', 'FUNCTION_INVOCATION_FAILED',
  'DIRECT_HOST', 'TRIEN_KHAI_VERCEL_BAN_NGAN',
])
const unknownVars = [...docsVars].filter((name) => !envNames.has(name) && !externalOrEnumNames.has(name)).sort()
const productionRequired = [
  'DATABASE_URL', 'JWT_SECRET', 'SIGNATURE_HMAC_SECRET', 'CORS_ORIGINS',
  'PUBLIC_DOMAIN', 'STORAGE_DRIVER', 'OTP_CHANNEL', 'ENABLE_QUICK_LOGIN',
  'MAX_UPLOAD_MB', 'CRON_SECRET',
]
const missingRequired = productionRequired.filter((name) => !docsVars.has(name))

const scriptNames = new Set([
  ...Object.keys(backendPackage.scripts ?? {}),
  ...Object.keys(frontendPackage.scripts ?? {}),
  ...Object.keys(rootPackage.scripts ?? {}),
])
const docsScripts = new Set(Array.from(doc.matchAll(/\bnpm run ([a-zA-Z0-9:_-]+)/g), (m) => m[1]))
const unknownScripts = [...docsScripts].filter((name) => !scriptNames.has(name)).sort()

let failures = 0
for (const name of unknownVars) {
  console.log(`FAIL | biến | ${name} không tồn tại trong env.ts hoặc .env.example`)
  failures++
}
for (const name of missingRequired) {
  console.log(`FAIL | production | ${name} bắt buộc hoặc có guard nhưng tài liệu không nhắc`)
  failures++
}
for (const name of unknownScripts) {
  console.log(`FAIL | script | npm run ${name} không tồn tại trong backend/package.json`)
  failures++
}

console.log(`TỔNG KẾT | PASS=${failures === 0 ? 1 : 0} FAIL=${failures}`)
process.exit(failures ? 1 : 0)
