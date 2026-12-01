import 'server-only'

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
}

export function requireSameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) throw new Error('Request origin is not allowed.')
  const allowed = [process.env.NEXT_PUBLIC_SITE_URL, process.env.FIGMA_PUBLIC_URL].filter(Boolean)
  if (allowed.includes(origin)) return
  try {
    const originHost = new URL(origin).host
    const requestHost = request.headers.get('x-forwarded-host') || request.headers.get('host')
    if (requestHost && originHost === requestHost) return
  } catch {
    // fall through
  }
  throw new Error('Request origin is not allowed.')
}

export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text()
  if (text.length > 12000) throw new Error('Request body is too large.')
  const body: unknown = JSON.parse(text)
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid JSON object.')
  return body as Record<string, unknown>
}

const attempts = new Map<string, { count: number; reset: number }>()
export function limitRequest(key: string, limit = 8, duration = 60000) {
  const now = Date.now()
  if (attempts.size > 5000) for (const [k,v] of attempts) if (v.reset < now) attempts.delete(k)
  const entry = attempts.get(key)
  if (entry && entry.reset > now) {
    if (entry.count >= limit) throw new Error('Too many requests. Please wait before retrying.')
    entry.count++
  } else attempts.set(key, { count: 1, reset: now + duration })
}
