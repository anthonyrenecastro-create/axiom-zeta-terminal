import { Type } from '@google/genai'
import { getGeminiClient } from '@/lib/gemini'
import { json, limitRequest, readBody, requireSameOrigin } from '@/lib/alert-http'

const TRIUNITY_MODEL = 'gemini-4-hydrogen'

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    limitRequest(`gemini:${request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local'}`, 12, 60000)

    const ai = getGeminiClient()
    if (!ai) {
      return json(
        {
          error:
            'GEMINI_API_KEY is not configured in this environment. Select or attach an API key in Settings > Secrets to enable live Gemini Triunity analysis.',
          code: 'GEMINI_NOT_CONFIGURED',
        },
        503,
      )
    }

    const body = await readBody(request)
    const symbol = typeof body.symbol === 'string' ? body.symbol.slice(0, 24).trim() : ''
    const name = typeof body.name === 'string' ? body.name.slice(0, 64).trim() : symbol
    const mint = typeof body.mint === 'string' ? body.mint.slice(0, 64).trim() : ''
    const price = typeof body.price === 'number' && Number.isFinite(body.price) ? body.price : null
    const liquidity =
      typeof body.liquidity === 'number' && Number.isFinite(body.liquidity) ? body.liquidity : null
    const volume24h =
      typeof body.volume24h === 'number' && Number.isFinite(body.volume24h) ? body.volume24h : null
    const change24h =
      typeof body.change === 'number' && Number.isFinite(body.change) ? body.change : null
    const sourceMode = body.sourceMode === 'live-dexscreener' ? 'live-dexscreener' : 'demo-scenario'
    const accountEquity =
      typeof body.accountEquity === 'number' && Number.isFinite(body.accountEquity)
        ? body.accountEquity
        : 100
    const openPositions =
      typeof body.openPositions === 'number' && Number.isFinite(body.openPositions)
        ? body.openPositions
        : 0
    const paused = body.paused === true

    if (!symbol || price === null || price <= 0) {
      return json({ error: 'Valid token symbol and positive observed price are required.' }, 400)
    }

    const prompt = [
      `Analyze the following Solana asset snapshot for the Axiom Zeta Triunity Intelligence panel:`,
      `- Symbol: ${symbol} (${name || 'Unknown'})`,
      `- Mint / Identifier: ${mint || 'Unavailable'}`,
      `- Source Mode: ${sourceMode === 'live-dexscreener' ? 'Live DexScreener Read-Only Observation' : 'Deterministic Demonstration Fixture'}`,
      `- Observed Price (USD): $${price}`,
      `- 24h Price Change: ${change24h !== null ? `${change24h}%` : 'Unavailable'}`,
      `- Observed Liquidity (USD): ${liquidity !== null ? `$${liquidity.toLocaleString('en-US')}` : 'Unavailable'}`,
      `- Observed 24h Volume (USD): ${volume24h !== null ? `$${volume24h.toLocaleString('en-US')}` : 'Unavailable'}`,
      `- Paper Account State: Equity $${accountEquity.toFixed(2)}, Open Positions ${openPositions}/3, Risk Governor ${paused ? 'HALTED' : 'ACTIVE'}`,
      `Produce a disciplined, conservative, advisory-only Triunity assessment with supporting evidence, opposing risks, and explicit invalidation conditions.`,
    ].join('\n')

    const response = await ai.models.generateContent({
      model: TRIUNITY_MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          'You are Triunity Intelligence inside Axiom Zeta Trader Terminal. You provide structured, conservative, advisory-only trading research. Never promise profits, never claim token safety is verified on-chain unless explicitly stated in inputs, never bypass the Euler Risk Governor, and clearly highlight missing data or liquidity/slippage risks. Keep each bullet concise (under 14 words).',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            stance: {
              type: Type.STRING,
              description: 'Short conservative stance such as "Cautious watch", "Consider paper entry", or "Reject / avoid".',
            },
            confidenceNote: {
              type: Type.STRING,
              description: 'Explicit uncertainty note, e.g. "Low-to-moderate · not statistically calibrated".',
            },
            summary: {
              type: Type.STRING,
              description: 'Two-sentence plain-language synthesis of the observation.',
            },
            recommendedStrategy: {
              type: Type.STRING,
              description: 'Short strategy tag such as "MOMENTUM-01" or "OBSERVE-ONLY".',
            },
            supportingEvidence: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Exactly 3 concise supporting observations based only on supplied inputs.',
            },
            opposingRisks: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Exactly 3 concise reasons not to trade or risks from the supplied inputs.',
            },
            invalidationConditions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Exactly 3 concrete measurable invalidation conditions.',
            },
          },
          required: [
            'stance',
            'confidenceNote',
            'summary',
            'recommendedStrategy',
            'supportingEvidence',
            'opposingRisks',
            'invalidationConditions',
          ],
        },
      },
    })

    const rawText = (response.text ?? '').trim()
    if (!rawText) {
      return json({ error: 'Gemini returned an empty response.' }, 502)
    }

    const analysis = JSON.parse(rawText)
    return json({
      analysis,
      model: TRIUNITY_MODEL,
      generatedAt: new Date().toISOString(),
      sourceMode,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to complete Gemini Triunity analysis.'
    const status = /origin/i.test(message) ? 403 : /Too many/i.test(message) ? 429 : 502
    return json({ error: message }, status)
  }
}
