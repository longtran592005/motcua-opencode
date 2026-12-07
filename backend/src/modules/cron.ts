import { Router } from 'express'
import { timingSafeEqual } from 'node:crypto'
import { env } from '../config/env'
import { prisma } from '../lib/prisma'
import { purgeExpiredIdempotencyKeys } from '../middleware/idempotency'
import { runSlaJobSafe } from './workflow/sla'

export const cronRouter = Router()

function hasValidToken(req: { headers: Record<string, string | string[] | undefined> }): boolean {
  if (!env.CRON_SECRET) return false
  const auth = req.headers.authorization
  const value = Array.isArray(auth) ? auth[0] : auth
  const expected = `Bearer ${env.CRON_SECRET}`
  if (!value || value.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(value), Buffer.from(expected))
}

async function runCron(req: any, res: any): Promise<void> {
  if (!hasValidToken(req)) {
    res.status(404).json({ success: false })
    return
  }
  const results: Record<string, unknown> = {}
  try {
    results.idempotency = await purgeExpiredIdempotencyKeys()
  } catch (error) {
    results.idempotency = { error: String(error) }
  }
  try {
    results.sla = await runSlaJobSafe()
  } catch (error) {
    results.sla = { error: String(error) }
  }
  try {
    const cutoff = new Date(Date.now() - env.CHAT_RETENTION_DAYS * 24 * 3600_000)
    const sessions = await prisma.chatSession.deleteMany({ where: { updatedAt: { lt: cutoff } } })
    const feedback = await prisma.chatFeedback.deleteMany({ where: { createdAt: { lt: cutoff } } })
    results.chatRetention = { sessions: sessions.count, feedback: feedback.count }
  } catch (error) {
    results.chatRetention = { error: String(error) }
  }
  try {
    const cutoff = new Date(Date.now() - 10 * 60 * 1000)
    const stale = await prisma.knowledgeDocument.updateMany({
      where: { status: 'PROCESSING', updatedAt: { lt: cutoff } },
      data: { status: 'FAILED', errorMessage: 'Xử lý tri thức quá 10 phút.' },
    })
    results.knowledgeStale = { count: stale.count }
  } catch (error) {
    results.knowledgeStale = { error: String(error) }
  }
  res.json({ success: true, data: results })
}

cronRouter.get('/daily', runCron)
cronRouter.post('/daily', runCron)
