import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { json, readBody, requireSameOrigin, limitRequest } from '@/lib/alert-http'
import { isAllowedPushEndpoint } from '@/lib/opportunity-analysis'
import { createHash, randomBytes } from 'node:crypto'

export async function GET() {
  try {
    const user = await appAuth.currentUser()
    if (!user) return json({ error: 'Sign in to access your private alerts.' }, 401)
    const payload = await getPayloadClient()
    const [rules, alerts, deliveries, subscriptions, ticks] = await Promise.all([
      payload.find({ collection: 'monitor-rules', overrideAccess: false, user, depth: 0, limit: 5, sort: '-createdAt' }),
      payload.find({ collection: 'opportunity-alerts', overrideAccess: false, user, depth: 0, limit: 25, sort: '-createdAt' }),
      payload.find({ collection: 'notification-deliveries', overrideAccess: false, user, depth: 0, limit: 30, sort: '-createdAt' }),
      payload.count({ collection: 'push-subscriptions', overrideAccess: false, user }),
      // Trusted operational heartbeat only; never expose other users' records.
      payload.find({ collection: 'monitor-ticks', overrideAccess: true, where: { source: { equals: 'scheduler' } }, limit: 1, sort: '-createdAt' }),
    ])
    return json({
      rules: rules.docs, alerts: alerts.docs, deliveries: deliveries.docs, devices: subscriptions.totalDocs,
      user: { email: user.email, emailEnabled: !!user.emailEnabled, telegramEnabled: !!user.telegramEnabled, telegramLinked: !!user.telegramChatId },
      configuration: {
        email: !!(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_FROM),
        telegram: !!process.env.TELEGRAM_BOT_TOKEN,
        push: !!(process.env.WEB_PUSH_PUBLIC_KEY && process.env.WEB_PUSH_PRIVATE_KEY && process.env.WEB_PUSH_SUBJECT),
        publicPushKey: process.env.WEB_PUSH_PUBLIC_KEY ?? null,
        schedulerSecretConfigured: !!process.env.MONITOR_CRON_SECRET,
        lastSchedulerTick: ticks.docs[0]?.createdAt ?? null,
      },
    })
  } catch { return json({ error: 'Monitoring service unavailable. Your records have not been replaced with demo data.' }, 503) }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const user = await appAuth.currentUser()
    if (!user) return json({ error: 'Sign in first.' }, 401)
    limitRequest(`monitor:${user.id}`, 20)
    const payload = await getPayloadClient()
    const body = await readBody(request)
    if (body.action === 'addRule') {
      const numeric = (name: string, min: number, max: number) => {
        const v = body[name]
        if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new Error(`Invalid ${name}.`)
        return v
      }
      if (typeof body.mint !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(body.mint)) throw new Error('Enter an exact Solana mint.')
      const targetPrice = numeric('targetPrice', 1e-9, 1e9), stopPrice = numeric('stopPrice', 1e-9, 1e9)
      if (targetPrice <= stopPrice) throw new Error('Target must exceed stop.')
      await payload.create({
        collection: 'monitor-rules', overrideAccess: false, user,
        data: { owner: user.id, mint: body.mint, targetPrice, stopPrice, enabled: true,
          roundTripCostPct: numeric('roundTripCostPct', .1, 50), minNetTargetPct: numeric('minNetTargetPct', .1, 1000),
          minLiquidity: numeric('minLiquidity', 50000, 1e12), minVolume24h: numeric('minVolume24h', 0, 1e12), minMomentum5m: numeric('minMomentum5m', 0, 100) },
      })
    } else if (body.action === 'toggleRule') {
      if (typeof body.id !== 'string' || typeof body.enabled !== 'boolean') throw new Error('Invalid rule update.')
      await payload.update({ collection: 'monitor-rules', overrideAccess: false, user, id: body.id, data: { enabled: body.enabled } })
    } else if (body.action === 'preferences') {
      if (typeof body.emailEnabled !== 'boolean' || typeof body.telegramEnabled !== 'boolean') throw new Error('Invalid preferences.')
      await payload.update({ collection: 'users', overrideAccess: false, user, context: { alertPreferences: true }, id: user.id, data: { emailEnabled: body.emailEnabled, telegramEnabled: body.telegramEnabled } })
    } else if (body.action === 'check') {
      // Unique durable minute slot bounds calls across instances.
      const key = `manual:${user.id}:${Math.floor(Date.now()/60000)}`
      const exists = await payload.count({ collection: 'monitor-ticks', overrideAccess: true, where: { key: { equals: key } } })
      if (exists.totalDocs) return json({ error: 'Already checked this minute. Wait for the next minute.' }, 429)
      await payload.create({ collection: 'monitor-ticks', overrideAccess: true, data: { key, source: 'manual' } })
      const rules = await payload.find({ collection: 'monitor-rules', overrideAccess: false, user, where: { enabled: { equals: true } }, limit: 5 })
      for (const rule of rules.docs) {
        const job = await payload.jobs.queue({ task: 'monitor-rule', overrideAccess: true, input: { ruleId: rule.id }, queue: 'alerts' })
        await payload.jobs.runByID({ id: job.id, overrideAccess: true, silent: true })
      }
    } else if (body.action === 'subscribePush') {
      const subscription = body.subscription as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined
      if (!subscription || typeof subscription.endpoint !== 'string' || subscription.endpoint.length > 2048 || !isAllowedPushEndpoint(subscription.endpoint) ||
        typeof subscription.keys?.p256dh !== 'string' || !/^[A-Za-z0-9_-]{80,100}$/.test(subscription.keys.p256dh) ||
        typeof subscription.keys?.auth !== 'string' || !/^[A-Za-z0-9_-]{20,30}$/.test(subscription.keys.auth)) throw new Error('Unsupported push subscription.')
      const endpointHash = createHash('sha256').update(subscription.endpoint).digest('hex')
      const existing = await payload.find({ collection: 'push-subscriptions', overrideAccess: false, user, where: { endpointHash: { equals: endpointHash } }, limit: 1 })
      if (!existing.totalDocs) {
        const count = await payload.count({ collection: 'push-subscriptions', overrideAccess: false, user })
        if (count.totalDocs >= 10) throw new Error('Maximum of ten devices. Disable an old device first.')
        await payload.create({ collection: 'push-subscriptions', overrideAccess: false, user, context: { alertSubscription: true },
          data: { owner: user.id, endpointHash, endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, authKey: subscription.keys.auth } })
      }
    } else if (body.action === 'unsubscribePush') {
      if (typeof body.endpoint !== 'string') throw new Error('Invalid push endpoint.')
      const endpointHash = createHash('sha256').update(body.endpoint).digest('hex')
      await payload.delete({ collection: 'push-subscriptions', overrideAccess: false, user, where: { endpointHash: { equals: endpointHash } } })
    } else if (body.action === 'telegramStart') {
      if (!process.env.TELEGRAM_BOT_TOKEN) return json({ error: 'Telegram is not configured.' }, 503)
      const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getMe`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      const bot = await response.json()
      if (!response.ok || !bot.ok || !/^[A-Za-z0-9_]+$/.test(bot.result?.username)) throw new Error('Telegram bot configuration could not be verified.')
      const code = randomBytes(24).toString('hex')
      await payload.update({ collection: 'users', overrideAccess: false, user, context: { alertPreferences: true, telegramProof: true }, id: user.id,
        data: { telegramLinkHash: createHash('sha256').update(code).digest('hex'), telegramLinkExpires: new Date(Date.now()+600000).toISOString() } })
      return json({ success: true, telegramURL: `https://t.me/${bot.result.username}?start=${code}` })
    } else if (body.action === 'telegramVerify') {
      const linkState = await payload.findByID({ collection: 'users', overrideAccess: false, user, id: user.id, showHiddenFields: true })
      if (!process.env.TELEGRAM_BOT_TOKEN || !linkState.telegramLinkHash || !linkState.telegramLinkExpires || Date.parse(linkState.telegramLinkExpires) < Date.now())
        throw new Error('Create a fresh Telegram link first.')
      const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getUpdates?limit=100&timeout=0`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      const result = await response.json()
      if (!response.ok || !result.ok || !Array.isArray(result.result)) throw new Error('Telegram linking unavailable. Ensure this bot has no webhook configured.')
      const match = result.result.find((update: { message?: { text?: string; date?: number; chat?: { type?: string } } }) => {
        const m = update.message
        const code = m?.text?.match(/^\/start ([a-f0-9]{48})$/)?.[1]
        return code && m?.chat?.type === 'private' && m.date && m.date * 1000 > Date.now()-600000 && createHash('sha256').update(code).digest('hex') === linkState.telegramLinkHash
      })
      if (!match) throw new Error('No matching private /start message found. Open the link, press Start, then verify again.')
      await payload.update({ collection: 'users', overrideAccess: false, user, context: { alertPreferences: true, telegramProof: true }, id: user.id,
        data: { telegramChatId: String(match.message.chat.id), telegramLinkHash: null, telegramLinkExpires: null, telegramEnabled: true } })
    } else if (body.action === 'test') {
      limitRequest(`test:${user.id}`, 1, 900000)
      const recent = await payload.count({ collection: 'opportunity-alerts', overrideAccess: false, user, where: { and: [{ title: { equals: 'Axiom Zeta delivery test' } }, { createdAt: { greater_than: new Date(Date.now()-900000).toISOString() } }] } })
      if (recent.totalDocs) throw new Error('A test was already requested in the last 15 minutes.')
      const rules = await payload.find({ collection: 'monitor-rules', overrideAccess: false, user, limit: 1 })
      if (!rules.docs[0]) throw new Error('Save a monitoring rule before testing delivery.')
      const alert = await payload.create({ collection: 'opportunity-alerts', overrideAccess: true, data: {
        owner: user.id, rule: rules.docs[0].id, dedupeKey: `test:${user.id}:${Math.floor(Date.now()/900000)}`, title: 'Axiom Zeta delivery test',
        body: 'This is your explicitly requested notification test. No opportunity was detected and no trade was approved.', evidence: { test: true },
      } })
      const { dispatchAlert } = await import('@/lib/monitor-service')
      await dispatchAlert(payload, alert, user)
    } else return json({ error: 'Unsupported monitoring action.' }, 400)
    return json({ success: true })
  } catch (err) {
    const message = err instanceof Error ? err.message : ''
    const safe = /^(Invalid |Enter |Target |Maximum |Already |Too many |Unsupported push|Create a fresh|No matching|A test |Save a monitoring|Telegram linking)/.test(message)
    return json({ error: safe ? message : 'Action failed. Check configuration and try again; existing data was preserved.' }, 400)
  }
}
