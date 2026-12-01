// Deliberately no transaction construction, signing, broadcast or client override.
export async function POST() {
  return Response.json({
    allowed: false,
    code: 'LIVE_EXECUTION_DISABLED',
    error: 'Live execution is disabled. Wallet connection or a local ownership proof cannot authorize an order.',
    missingControls: ['Server-authenticated wallet session', 'Verified expiring quote', 'On-chain token verification', 'Authoritative server risk state', 'Atomic idempotent order reservation', 'Transaction simulation and confirmation'],
  }, { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
}
