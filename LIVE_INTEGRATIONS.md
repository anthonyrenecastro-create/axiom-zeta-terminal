# Live integration delivery

## Implemented
- Next.js server runtime and Figma-managed Payload backend.
- Restored terminal with browser-local demonstration state only.
- Read-only `/integrations/market?mint=…` boundary for the public DexScreener API:
  fixed upstream host, exact Solana base-token match, bounded timeout, finite price
  validation, explicit nullable missing fields, no simulated fallback, no-store
  responses, and conservative per-process throttling.
- Market Intelligence displays actual response provenance and retrieval time.

## Explicit remaining gates
This is not yet a production trading system. `/integrations/execution` is a
fail-closed policy endpoint: every POST returns 403 and no transaction is built.
Integrations supports Phantom/Solflare connection and a five-minute, origin-bound
message with a cryptographic nonce. Ed25519 signatures are checked in the browser
only; this is local ownership evidence, not app authentication or server
authorization. Account changes/disconnects invalidate proof. No wallet data or
signature is persisted, and no transaction-signing method is exposed.
Public lookup is unauthenticated and requires distributed rate limiting/abuse
protection and provider-terms review before public scale.

Demo fixtures, strategy definitions and verification scenarios stay in code.
Demo account/ledger state stays in this browser; it is not a production record.
No existing browser records are silently imported into Payload.

App users now exist separately from Payload admins for alert monitoring.
Before adding cross-device financial portfolios or live orders, implement
owner-scoped trading accounts, append-only fills,
idempotent orders, atomic reservations and reconciliation. Model these as
Payload operational collections with server-owned lifecycle fields and
collection-level invariants. Never trust client balances, risk decisions, prices,
order ownership or execution status.

Private RPC, AI, and quote-provider credentials must be collected through Make's
environment-variable card and consumed only by server code. Never store them in
Payload documents, browser storage or NEXT_PUBLIC variables.

Live swaps additionally require tested independent server risk checks, exact
mint/on-chain verification, expiring quotes, wallet authorization, transaction
simulation, signature confirmation, retry/idempotency policies, provider outage
halts, monitoring, and independent security review. Never request wallet secrets.

## Desktop and mobile alerts

Open `/alerts` on the published HTTPS site. This fixed page is static; private
account, monitor, and delivery data is fetched at request time with no-store
responses. Email/password accounts use Payload auth and an isolated HTTP-only
`app-session` cookie. Verify the registration email before signing in. CMS-admin
cookies are not read or modified by app login/logout.

Collections: users, monitor-rules, push-subscriptions, opportunity-alerts,
notification-deliveries, monitor-ticks. No personal starter documents are seeded
and no demonstration balances are imported. Alerts and deliveries are
server-owned, owner-readable operational records, not editable editorial drafts.

Live monitoring screens exact Solana base-token observations from DexScreener
against volume, liquidity, five-minute momentum, and user stop/target/cost
assumptions. A positive *target-scenario* return is not an expected return.
There is no calibrated forecast, executable quote, cross-provider verification,
or on-chain token-safety approval. Never describe these as guaranteed profitable
trades or approved orders.

### Delivery activation
- Resend: configure RESEND_API_KEY and ALERT_EMAIL_FROM using a verified sender.
  Registration verification uses the official Payload Resend adapter. Alert
  emails require the account owner's explicit opt-in.
- Telegram: configure TELEGRAM_BOT_TOKEN for a dedicated bot without a webhook.
  Each user creates a ten-minute deep link, presses Start, then verifies in-app.
  A hash of the pairing code is stored temporarily, not the bot credential.
  Linking inspects the latest 100 getUpdates results; high-volume bots need a
  dedicated authenticated webhook integration before scale.
- Web push: configure a matching WEB_PUSH_PUBLIC_KEY and WEB_PUSH_PRIVATE_KEY
  pair, and WEB_PUSH_SUBJECT (a mailto contact or HTTPS contact URI). Private key
  stays server-side. Only the public key is returned to a signed-in browser.
  Each device registers `/axiom-sw.js` and requests permission on a user gesture.
  iOS/iPadOS 16.4+ requires installing the published site to the Home Screen.
  Financial/account data is deliberately not cached offline.

### Required external scheduler

No production scheduler has been provisioned by this code. Until a trusted
scheduler invokes it regularly, closing every browser stops new scans.

Configure a hosted scheduler to POST to
`https://<your-published-url>/monitoring/tick` once per minute with header
`Authorization: Bearer <MONITOR_CRON_SECRET>`. Use a random secret of at least
32 characters and store it in the scheduler's secret vault, never its URL.
The endpoint fails closed when the secret is missing/short.

Each accepted minute tick persists a heartbeat, queues up to ten oldest enabled
rules as Payload jobs, and runs up to ten jobs. Jobs have per-rule concurrency
controls. Larger watchlists need a dedicated scaled worker/scheduler and
measured provider quotas. The browser offers optional visible-page checks every
65 seconds; those are explicitly not background monitoring.

Research alerts are limited to one per rule per 15 minutes. Provider delivery
attempts are claimed before sending. Resend also receives an idempotency key.
A crash after provider acceptance but before status persistence leaves an
ambiguous `attempting` record: it is not automatically retried. Provider
acceptance is not device receipt; OS/network settings can delay or suppress push.
Inspect the delivery test in the inbox before relying on any channel.

### Remaining release checks

Real registration email receipt, verified sign-in on two physical devices,
Telegram pairing, push consent/device display, provider delivery, and sustained
scheduled scans require the owner's real configuration and device consent.
Do not mark these passed from compilation or credential presence alone.
Before public scale, add distributed auth throttling/anti-abuse controls, data
retention for monitor ticks/jobs/alerts, a dedicated delivery worker, and alert
volume/provider-cost budgets. Existing per-process auth throttling is not a
distributed security boundary.
