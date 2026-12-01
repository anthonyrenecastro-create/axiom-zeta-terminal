'use client'

import { useState } from 'react'

export interface LiveObservation {
  mint: string
  symbol: string
  pair: string
  price: number
  liquidity: number | null
  volume24h: number | null
  retrievedAt: string
  provider: string
}

const PRESET_MINTS: { label: string; mint: string }[] = [
  { label: 'SOL (Wrapped)', mint: 'So11111111111111111111111111111111111111112' },
  { label: 'JUP', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'JTO', mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL' },
  { label: 'BONK', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
]

export default function LiveMarket({
  onSelectObservation,
  onObservationCounted,
}: {
  onSelectObservation?: (obs: LiveObservation, target: 'Triunity Intelligence' | 'Trading Desk') => void
  onObservationCounted?: () => void
}) {
  const [mint, setMint] = useState('So11111111111111111111111111111111111111112')
  const [observation, setObservation] = useState<LiveObservation | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function lookupMint(targetMint: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setObservation(null)
    try {
      const res = await fetch(`/integrations/market?mint=${encodeURIComponent(targetMint)}`, { cache: 'no-store' })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || 'Market provider is unavailable.')
      setObservation(result)
      onObservationCounted?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to retrieve observation.')
    } finally {
      setBusy(false)
    }
  }

  async function lookup(event: React.FormEvent) {
    event.preventDefault()
    await lookupMint(mint)
  }

  const money = (n: number | null) =>
    n === null ? 'Unavailable' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 }).format(n)

  return (
    <section className="space-y-6 text-sm text-zinc-200">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-violet-300">Live provider observation</p>
        <h2 className="mt-2 text-2xl font-semibold">Market Intelligence</h2>
        <p className="mt-2 text-zinc-300">Read-only DexScreener data. Kept separate from all demonstration balances, fills, and research results.</p>
      </div>
      <form onSubmit={lookup} className="space-y-3 rounded-lg border border-zinc-700 bg-[#14111d] p-5">
        <label htmlFor="mint" className="block font-medium">Exact Solana token mint</label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="mint"
            value={mint}
            onChange={(e) => setMint(e.target.value)}
            required
            pattern="[1-9A-HJ-NP-Za-km-z]{32,44}"
            className="min-h-11 min-w-0 flex-1 rounded border border-zinc-600 bg-zinc-950 px-3 font-mono text-sm focus-visible:outline-2 focus-visible:outline-violet-400"
          />
          <button
            disabled={busy}
            className="min-h-11 rounded bg-violet-600 px-5 font-semibold text-white hover:bg-violet-500 focus-visible:outline-2 focus-visible:outline-violet-300"
          >
            {busy ? 'Checking provider…' : 'Fetch live observation'}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-zinc-400">Quick Solana mints:</span>
          {PRESET_MINTS.map((item) => (
            <button
              key={item.mint}
              type="button"
              disabled={busy}
              onClick={() => {
                setMint(item.mint)
                void lookupMint(item.mint)
              }}
              className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 hover:border-violet-500 hover:text-white"
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="text-zinc-300">No API key needed for this public endpoint. Only an exact base-token match on Solana is accepted.</p>
      </form>
      <div aria-live="polite">
        {error && <p role="alert" className="rounded border border-red-700 bg-red-950/30 p-4 text-red-200">{error}</p>}
        {observation && (
          <div className="space-y-5 rounded-lg border border-zinc-700 bg-[#14111d] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xl font-semibold">{observation.symbol} / USD</h3>
              <span className="rounded border border-emerald-700 px-3 py-2 text-sm text-emerald-200">Provider response received</span>
            </div>
            <dl className="grid gap-5 sm:grid-cols-3">
              {[
                ['Observed price', money(observation.price)],
                ['Liquidity', money(observation.liquidity)],
                ['24h volume', money(observation.volume24h)],
                ['Source', observation.provider],
                ['Retrieved at', new Date(observation.retrievedAt).toLocaleString()],
                ['Verification', 'Not performed'],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-zinc-300">{label}</dt>
                  <dd className="mt-1 font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="break-all font-mono text-sm text-zinc-300">
              Mint: {observation.mint}
              <br />
              Pair: {observation.pair}
            </p>
            {onSelectObservation && (
              <div className="flex flex-wrap gap-3 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => onSelectObservation(observation, 'Triunity Intelligence')}
                  className="min-h-10 rounded bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  Analyze {observation.symbol} with Gemini Triunity
                </button>
                <button
                  type="button"
                  onClick={() => onSelectObservation(observation, 'Trading Desk')}
                  className="min-h-10 rounded border border-zinc-600 px-4 text-xs font-semibold text-zinc-100 hover:bg-zinc-800"
                >
                  Paper trade {observation.symbol} at observed price
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="rounded-lg border border-amber-700 bg-amber-950/20 p-4 text-amber-200">
        Live execution remains disabled. Retrieval time is not the provider’s market-event timestamp; provider-side freshness and on-chain safety are unverified. This observation cannot authorize a trade.
      </div>
    </section>
  )
}
