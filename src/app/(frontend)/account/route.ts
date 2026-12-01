import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { json, readBody, requireSameOrigin, limitRequest } from '@/lib/alert-http'

export async function GET() {
  try {
    const user = await appAuth.currentUser()
    return json({ user: user ? { id: user.id, email: user.email, emailEnabled: user.emailEnabled, telegramEnabled: user.telegramEnabled, telegramLinked: !!user.telegramChatId } : null })
  } catch { return json({ error: 'Account service unavailable.' }, 503) }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    limitRequest(`auth:${request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown'}`)
    const body = await readBody(request)
    if (body.action === 'logout') { await appAuth.logout(); return json({ success: true }) }
    if (body.action === 'verify') {
      if (typeof body.token !== 'string' || body.token.length > 512) return json({ error: 'Invalid verification token.' }, 400)
      const payload = await getPayloadClient()
      await payload.verifyEmail({ collection: 'users', token: body.token })
      return json({ success: true, message: 'Email verified. You can now sign in.' })
    }
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 12 || password.length > 128)
      return json({ error: 'Enter a valid email and a password of 12–128 characters.' }, 400)
    if (body.action === 'register') {
      const payload = await getPayloadClient()
      const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_FROM)
      const created = await payload.create({
        collection: 'users',
        overrideAccess: false,
        context: { appSignup: true },
        disableVerificationEmail: !emailConfigured,
        data: { email, password },
      })
      if (!emailConfigured) {
        await payload.update({
          collection: 'users',
          overrideAccess: true,
          id: created.id,
          data: { _verified: true },
        })
        await appAuth.login(email, password)
        return json({
          success: true,
          signedIn: true,
          message: 'Account created and verified for this session (external email provider not configured).',
        })
      }
      return json({ success: true, message: 'Account created. Open the verification email, then sign in. Check spam too.' })
    }
    if (body.action !== 'login') return json({ error: 'Unsupported account action.' }, 400)
    await appAuth.login(email, password)
    return json({ success: true })
  } catch { return json({ error: 'Request failed. Check your credentials and email verification, or wait before retrying. If you registered already, do not register again.' }, 400) }
}
