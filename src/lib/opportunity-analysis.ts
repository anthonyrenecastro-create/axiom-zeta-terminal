export interface MarketEvidence {
  mint: string; pair: string; symbol: string; price: number
  liquidity: number | null; volume24h: number | null; momentum5m: number | null
  retrievedAt: string; provider: string
}
export interface RuleInputs {
  targetPrice: number; stopPrice: number; roundTripCostPct: number; minNetTargetPct: number
  minLiquidity: number; minVolume24h: number; minMomentum5m: number
}
export function analyzeCandidate(rule: RuleInputs, observation: MarketEvidence, now = Date.now()) {
  const age = now - Date.parse(observation.retrievedAt)
  const unavailable = !Number.isFinite(age) || age < -5000 || age > 60000 ||
    !Number.isFinite(observation.price) || observation.price <= 0 ||
    [observation.liquidity, observation.volume24h, observation.momentum5m].some(v => v === null || !Number.isFinite(v))
  if (unavailable) return { qualifies: false, reason: 'Required observation fields are missing or retrieval is stale.', netTargetPct: null }
  const netTargetPct = (rule.targetPrice / observation.price - 1) * 100 - rule.roundTripCostPct
  const qualifies = observation.price > rule.stopPrice && observation.price < rule.targetPrice &&
    observation.liquidity! >= rule.minLiquidity && observation.volume24h! >= rule.minVolume24h &&
    observation.momentum5m! >= rule.minMomentum5m && netTargetPct >= rule.minNetTargetPct
  return {
    qualifies, netTargetPct,
    reason: qualifies ? 'Momentum, liquidity, volume and user-defined target-after-cost thresholds met. Research candidate only; safety and execution route unverified.'
      : 'One or more momentum, liquidity, volume, stop/target or target-after-cost thresholds were not met.',
  }
}

export function isAllowedPushEndpoint(endpoint: string) {
  try {
    const u = new URL(endpoint)
    return u.protocol === 'https:' && !u.port && !u.username && !u.password &&
      ['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(u.hostname)
  } catch { return false }
}
