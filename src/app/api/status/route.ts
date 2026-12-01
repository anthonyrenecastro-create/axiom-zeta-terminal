import { json } from '@/lib/alert-http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return json({
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    dexScreenerReady: true,
    alertingReady: true,
    emailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_FROM),
    telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    pushConfigured: Boolean(
      process.env.WEB_PUSH_PUBLIC_KEY &&
        process.env.WEB_PUSH_PRIVATE_KEY &&
        process.env.WEB_PUSH_SUBJECT,
    ),
    schedulerConfigured: Boolean(
      process.env.MONITOR_CRON_SECRET && process.env.MONITOR_CRON_SECRET.length >= 32,
    ),
  })
}
