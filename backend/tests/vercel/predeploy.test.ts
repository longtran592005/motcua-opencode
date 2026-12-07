import { afterAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

process.env.CORS_ORIGINS = 'https://frontend-gia.example'
const { createApp } = await import('../../src/app')

const tempDir = mkdtempSync(join(tmpdir(), 'motcua-vercel-'))
const validEnv = join(tempDir, 'valid.env')
const invalidEnv = join(tempDir, 'invalid.env')
const invalidJwtEnv = join(tempDir, 'invalid-jwt.env')

writeFileSync(validEnv, [
  'NODE_ENV=production',
  'DATABASE_URL=postgresql://gia:gia@ep-gia-pooler.example.invalid/motcua?sslmode=require&pgbouncer=true&connection_limit=1',
  'JWT_SECRET=' + 'x'.repeat(48),
  'SIGNATURE_HMAC_SECRET=' + 'y'.repeat(48),
  'CORS_ORIGINS=https://frontend-gia.example',
  'PUBLIC_DOMAIN=https://frontend-gia.example',
  'STORAGE_DRIVER=s3',
  'S3_ENDPOINT=https://account-gia.r2.cloudflarestorage.com',
  'S3_REGION=auto',
  'S3_BUCKET=motcua-gia',
  'S3_ACCESS_KEY_ID=gia',
  'S3_SECRET_ACCESS_KEY=gia',
  'S3_FORCE_PATH_STYLE=true',
  'MAX_UPLOAD_MB=4',
  'CRON_SECRET=' + 'z'.repeat(40),
  'ENABLE_QUICK_LOGIN=false',
  'OTP_CHANNEL=EMAIL',
  'SMTP_HOST=smtp.example.invalid',
  'SMTP_PORT=587',
  'SMTP_USER=gia',
  'SMTP_PASS=gia',
  'MAIL_FROM=no-reply@example.invalid',
].join('\n'))

writeFileSync(invalidEnv, readFileSync(validEnv, 'utf8').replace(
  'CORS_ORIGINS=https://frontend-gia.example',
  'CORS_ORIGINS=*',
))
writeFileSync(invalidJwtEnv, readFileSync(validEnv, 'utf8').replace(
  'JWT_SECRET=' + 'x'.repeat(48),
  'JWT_SECRET=dev-only-secret-khong-dung-o-production-0123456789',
))

afterAll(() => rmSync(tempDir, { recursive: true, force: true }))

describe('Kiểm tra triển khai Vercel', () => {
  it('health /health trả trạng thái CSDL', async () => {
    const res = await request(createApp()).get('/health')
    expect([200, 503]).toContain(res.status)
  })
  it('health /api/v1/health hoạt động qua rewrite', async () => {
    const res = await request(createApp()).get('/api/v1/health')
    expect([200, 503]).toContain(res.status)
  })
  it('CORS cho origin frontend trong danh sách', async () => {
    const res = await request(createApp())
      .options('/api/v1/auth/login')
      .set('Origin', 'https://frontend-gia.example')
      .set('Access-Control-Request-Method', 'POST')
    expect(res.headers['access-control-allow-origin']).toBeDefined()
  })
  it('CORS từ miền lạ không có header cho phép', async () => {
    const res = await request(createApp())
      .options('/api/v1/auth/login')
      .set('Origin', 'https://mien-la.example')
      .set('Access-Control-Request-Method', 'POST')
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })
  it('cron thiếu token trả 404', async () => {
    const res = await request(createApp()).get('/api/v1/internal/cron/daily')
    expect([404, 401]).toContain(res.status)
  })
  it('predeploy:check cấu hình hợp lệ ra 0', () => {
    const out = spawnSync(process.execPath, [
      './node_modules/tsx/dist/cli.mjs', 'scripts/predeploy-check.ts',
      '--env-file', validEnv, '--bo-qua-ket-noi',
    ], { cwd: process.cwd(), encoding: 'utf8', env: { ...process.env } })
    expect(out.status).toBe(0)
  })
  it('predeploy:check CORS "*" ra fail', () => {
    const out = spawnSync(process.execPath, [
      './node_modules/tsx/dist/cli.mjs', 'scripts/predeploy-check.ts',
      '--env-file', invalidEnv, '--bo-qua-ket-noi',
    ], { cwd: process.cwd(), encoding: 'utf8', env: { ...process.env } })
    expect(out.status).not.toBe(0)
  })
  it('đầu ra predeploy không chứa giá trị bí mật giả', () => {
    const out = spawnSync(process.execPath, [
      './node_modules/tsx/dist/cli.mjs', 'scripts/predeploy-check.ts',
      '--env-file', validEnv, '--bo-qua-ket-noi',
    ], { cwd: process.cwd(), encoding: 'utf8', env: { ...process.env } })
    const text = `${out.stdout ?? ''}${out.stderr ?? ''}`
    expect(text).not.toContain(validEnv)
    expect(text).not.toContain('ep-gia-pooler')
  })
  it('predeploy:check JWT dev trong production ra fail', () => {
    const out = spawnSync(process.execPath, [
      './node_modules/tsx/dist/cli.mjs', 'scripts/predeploy-check.ts',
      '--env-file', invalidJwtEnv, '--bo-qua-ket-noi',
    ], { cwd: process.cwd(), encoding: 'utf8', env: { ...process.env } })
    expect(out.status).not.toBe(0)
  })
})
