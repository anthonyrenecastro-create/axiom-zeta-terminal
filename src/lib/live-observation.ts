import 'server-only'
import type { MarketEvidence } from './opportunity-analysis'

export async function liveObservation(mint: string): Promise<MarketEvidence> {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) throw new Error('Invalid mint')
  const res = await fetch(`https://api.dexscreener.com/token-pairs/v1/solana/${encodeURIComponent(mint)}`, {
    cache: 'no-store', signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error('Provider is unavailable or rate limited.')
  const raw: unknown = await res.json()
  if (!Array.isArray(raw)) throw new Error('Invalid provider response.')
  const numeric = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null
  const pairs = raw.filter(p => p?.chainId === 'solana' && p.baseToken?.address === mint && typeof p.pairAddress === 'string' && Number.isFinite(Number(p.priceUsd)) && Number(p.priceUsd) > 0)
  pairs.sort((a,b) => (numeric(b.liquidity?.usd) ?? 0) - (numeric(a.liquidity?.usd) ?? 0))
  const p = pairs[0]
  if (!p) throw new Error('No exact Solana base-token pair is available.')
  return {
    mint, pair: p.pairAddress, symbol: String(p.baseToken.symbol ?? 'Unknown').slice(0,32),
    price: Number(p.priceUsd), liquidity: numeric(p.liquidity?.usd), volume24h: numeric(p.volume?.h24),
    momentum5m: numeric(p.priceChange?.m5), retrievedAt: new Date().toISOString(), provider: 'DexScreener',
  }
}
