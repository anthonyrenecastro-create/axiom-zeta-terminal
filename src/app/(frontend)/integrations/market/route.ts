// Read-only, fixed-provider boundary. Never accepts URLs or credentials from callers.
const mintPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
let nextRequestAt = 0
const finiteNonnegative = (n: unknown): number | null =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null

export async function GET(request: Request) {
  const mint = new URL(request.url).searchParams.get('mint') ?? ''
  const reply = (body: unknown, status = 200) => Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
  if (!mintPattern.test(mint)) return reply({ error: 'Enter a valid, case-sensitive Solana mint address.' }, 400)
  // Conservative per-instance throttle; distributed gateway limits are still required before scale.
  if (Date.now() < nextRequestAt) return reply({ error: 'Please wait briefly before another provider request.' }, 429)
  nextRequestAt = Date.now() + 1500
  try {
    const response = await fetch(`https://api.dexscreener.com/token-pairs/v1/solana/${encodeURIComponent(mint)}`, {
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return reply({ error: response.status === 429 ? 'Provider rate limit reached. Try again later.' : 'Market provider returned an error.' }, 503)
    const raw: unknown = await response.json()
    if (!Array.isArray(raw)) return reply({ error: 'Provider returned an invalid observation format.' }, 502)
    const pairs = raw.filter(p => p && p.chainId === 'solana' && p.baseToken?.address === mint &&
      typeof p.pairAddress === 'string' && typeof p.priceUsd === 'string' &&
      Number.isFinite(Number(p.priceUsd)) && Number(p.priceUsd) > 0)
    pairs.sort((a,b) => (finiteNonnegative(b.liquidity?.usd) ?? 0) - (finiteNonnegative(a.liquidity?.usd) ?? 0))
    const pair = pairs[0]
    if (!pair) return reply({ error: 'No exact Solana base-token pair with a valid USD price is available.' }, 404)
    return reply({
      mint,
      symbol: typeof pair.baseToken.symbol === 'string' ? pair.baseToken.symbol.slice(0, 32) : 'Unknown',
      pair: pair.pairAddress,
      price: Number(pair.priceUsd),
      liquidity: finiteNonnegative(pair.liquidity?.usd),
      volume24h: finiteNonnegative(pair.volume?.h24),
      provider: 'DexScreener',
      retrievedAt: new Date().toISOString(),
      marketTimestamp: null,
      verification: 'unverified',
      mode: 'live-observation-only',
    })
  } catch {
    return reply({ error: 'Provider request timed out or failed. No substitute or simulated price was returned.' }, 503)
  }
}
