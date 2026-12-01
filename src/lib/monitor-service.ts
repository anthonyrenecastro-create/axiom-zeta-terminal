import 'server-only'
import type { Payload } from 'payload'
import type { OpportunityAlert, User } from '@/payload-types'
import { sendNotification } from 'web-push'
import { analyzeCandidate, isAllowedPushEndpoint } from './opportunity-analysis'
import { liveObservation } from './live-observation'

export async function dispatchAlert(payload: Payload, alert: OpportunityAlert, user: User) {
  const subscriptions = await payload.find({ collection: 'push-subscriptions', overrideAccess: true, where: { owner: { equals: user.id } }, limit: 10, depth: 0 })
  const channels: { channel: 'email' | 'telegram' | 'push'; device?: typeof subscriptions.docs[number] }[] = []
  if (user.emailEnabled && user._verified) channels.push({ channel: 'email' })
  if (user.telegramEnabled && user.telegramChatId) channels.push({ channel: 'telegram' })
  for (const device of subscriptions.docs) channels.push({ channel: 'push', device })
  for (const { channel, device } of channels) {
    const identity = `${alert.id}:${channel}:${device?.id ?? ''}`
    const prior = await payload.count({ collection: 'notification-deliveries', overrideAccess: true, where: { identity: { equals: identity } } })
    if (prior.totalDocs) continue
    // Claim before sending. Ambiguous interrupted sends are never silently retried.
    const delivery = await payload.create({ collection: 'notification-deliveries', overrideAccess: true, data: { owner: user.id, identity, alert: alert.id, channel, status: 'attempting' } })
    let status: 'accepted' | 'unavailable' | 'failed' = 'failed'
    let detail = 'Provider request failed. No delivery confirmation is available.'
    try {
      if (channel === 'email') {
        if (!process.env.RESEND_API_KEY || !process.env.ALERT_EMAIL_FROM) {
          status = 'unavailable'; detail = 'Email service is not configured.'
        } else {
          const response = await fetch('https://api.resend.com/emails', {
            method: 'POST', signal: AbortSignal.timeout(8000),
            headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': identity },
            body: JSON.stringify({
              from: process.env.ALERT_EMAIL_FROM, to: [user.email], subject: alert.title,
              text: `${alert.body}\n\nOpen your Axiom Zeta app to inspect the evidence. Not financial advice; no trade has been approved. Disable emails in Alerts & Monitoring at any time.`,
            }),
          })
          const result = await response.json()
          if (!response.ok || typeof result.id !== 'string') throw new Error('Provider rejected request')
          status = 'accepted'; detail = 'Email provider accepted the message; inbox delivery is not confirmed.'
        }
      } else if (channel === 'telegram') {
        if (!process.env.TELEGRAM_BOT_TOKEN) { status = 'unavailable'; detail = 'Telegram bot is not configured.' }
        else {
          const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
            method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: user.telegramChatId, text: `${alert.title}\n\n${alert.body}`, disable_web_page_preview: true }),
          })
          const result = await response.json()
          if (!response.ok || result.ok !== true) throw new Error('Telegram rejected message')
          status = 'accepted'; detail = 'Telegram accepted the message; device receipt is not confirmed.'
        }
      } else if (device) {
        if (!process.env.WEB_PUSH_PUBLIC_KEY || !process.env.WEB_PUSH_PRIVATE_KEY || !process.env.WEB_PUSH_SUBJECT) {
          status = 'unavailable'; detail = 'Web push is not configured.'
        } else {
          if (!isAllowedPushEndpoint(device.endpoint)) throw new Error('Unsupported push service')
          await sendNotification({ endpoint: device.endpoint, keys: { auth: device.authKey, p256dh: device.p256dh } },
            JSON.stringify({ title: alert.title, body: 'A new research candidate or delivery test is available. Open Axiom Zeta to inspect it.', tag: alert.id }),
            { TTL: 300, timeout: 8000, vapidDetails: { subject: process.env.WEB_PUSH_SUBJECT, publicKey: process.env.WEB_PUSH_PUBLIC_KEY, privateKey: process.env.WEB_PUSH_PRIVATE_KEY } })
          status = 'accepted'; detail = 'Push service accepted the notification; device display is not confirmed.'
        }
      }
    } catch (error) {
      if (channel === 'push' && device && error && typeof error === 'object' && 'statusCode' in error && [404,410].includes(Number(error.statusCode))) {
        await payload.delete({ collection: 'push-subscriptions', overrideAccess: true, id: device.id })
        detail = 'Expired push subscription removed. Enable push again on this device.'
      }
    }
    await payload.update({ collection: 'notification-deliveries', overrideAccess: true, id: delivery.id, data: { status, detail } })
  }
}

export async function monitorRule(payload: Payload, ruleId: string) {
  const rule = await payload.findByID({ collection: 'monitor-rules', id: ruleId, overrideAccess: true, depth: 0 })
  if (!rule.enabled) return
  const ownerId = typeof rule.owner === 'object' ? rule.owner.id : rule.owner
  const user = await payload.findByID({ collection: 'users', id: ownerId, overrideAccess: true, depth: 0 })
  if (!user._verified) return
  let reason: string
  try {
    const observation = await liveObservation(rule.mint)
    const result = analyzeCandidate(rule, observation)
    reason = result.reason
    if (result.qualifies) {
      const recent = await payload.count({
        collection: 'opportunity-alerts', overrideAccess: true,
        where: { and: [{ rule: { equals: rule.id } }, { createdAt: { greater_than: new Date(Date.now() - 900000).toISOString() } }] },
      })
      if (recent.totalDocs) reason = 'Candidate still qualifies. Alert suppressed by the 15-minute cooldown.'
      else {
        const alert = await payload.create({
          collection: 'opportunity-alerts', overrideAccess: true,
          data: {
            owner: user.id, rule: rule.id, dedupeKey: `${rule.id}:${Math.floor(Date.now()/900000)}`,
            title: `${observation.symbol}: research thresholds met`,
            body: `Live observation $${observation.price}. Your target $${rule.targetPrice} implies ${result.netTargetPct!.toFixed(2)}% target-scenario return after your ${rule.roundTripCostPct}% cost assumption. This is NOT expected profit or trade approval. Token safety, quote, price impact, provider event freshness and likelihood of reaching the target are unverified.`,
            evidence: { observation, rule: { target: rule.targetPrice, stop: rule.stopPrice, roundTripCostPct: rule.roundTripCostPct }, analysis: result, marketEventTimestamp: null, tradeApproved: false },
          },
        })
        await dispatchAlert(payload, alert, user)
      }
    }
  } catch {
    reason = 'Observation or notification processing failed. Inspect delivery history. No simulated market fallback was used.'
  }
  await payload.update({ collection: 'monitor-rules', overrideAccess: true, id: rule.id, data: { lastCheckedAt: new Date().toISOString(), lastDecision: reason } })
}
