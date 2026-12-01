import { timingSafeEqual } from 'node:crypto'
import { getPayloadClient } from '@/lib/payload'
import { json } from '@/lib/alert-http'

export async function POST(request: Request) {
  const secret = process.env.MONITOR_CRON_SECRET
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '')
  if (!secret || secret.length < 32 || !token || Buffer.byteLength(token) !== Buffer.byteLength(secret) || !timingSafeEqual(Buffer.from(token),Buffer.from(secret)))
    return json({ error: 'Scheduler authorization required.' }, 401)
  try {
    const payload = await getPayloadClient()
    const key = `scheduler:${Math.floor(Date.now()/60000)}`
    const exists = await payload.count({ collection: 'monitor-ticks', overrideAccess: true, where: { key: { equals: key } } })
    if (exists.totalDocs) return json({ success: true, skipped: true })
    await payload.create({ collection: 'monitor-ticks', overrideAccess: true, data: { key, source: 'scheduler' } })
    const rules = await payload.find({ collection: 'monitor-rules', overrideAccess: true, where: { enabled: { equals: true } }, sort: 'lastCheckedAt', limit: 10, depth: 0 })
    for (const rule of rules.docs) await payload.jobs.queue({ task: 'monitor-rule', queue: 'alerts', overrideAccess: true, input: { ruleId: rule.id } })
    await payload.jobs.run({ queue: 'alerts', limit: 10, overrideAccess: true, silent: true })
    return json({ success: true, scheduled: rules.docs.length })
  } catch { return json({ error: 'Monitor tick failed. Inspect server diagnostics; this response does not confirm delivery.' }, 503) }
}
