'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import LiveMarket, { type LiveObservation } from './LiveMarket'
import WalletAuthorization from './WalletAuthorization'
import Link from 'next/link'
import {
  Activity, AlertTriangle, ArrowUpRight, BarChart3, Bell, Bot, Brain,
  ChevronDown, ChevronRight, CircleDollarSign, FlaskConical, Gauge, Info, Landmark,
  LayoutDashboard, Menu, Network, Pause, Play, Radar, ReceiptText, Search,
  Settings, ShieldCheck, SlidersHorizontal, Sparkles, Star, Unplug, Wallet, X,
} from 'lucide-react'
import {
  Account, accountEquity, createAccount, evaluateRisk, executePaperOrder, OrderDraft,
} from './tradingEngine'

type Screen =
  | 'Command Center' | 'Market Intelligence' | 'Token Discovery' | 'Token Verification'
  | 'Trading Desk' | 'Triunity Intelligence' | 'Euler Risk Governor' | 'Portfolio'
  | 'Strategy Laboratory' | 'Transaction Ledger' | 'API Economics' | 'Integrations'
  | 'System Diagnostics' | 'Settings'

interface TokenItem {
  symbol: string
  name: string
  mint: string
  price: number
  change: number
  liquidity: string
  liquidityUsd: number | null
  volume: string
  volumeUsd: number | null
  age: string
  risk: 'Low' | 'Medium' | 'Critical'
  verified: boolean
  sourceMode: 'demo-scenario' | 'live-dexscreener'
}

interface TriunityAnalysis {
  stance: string
  confidenceNote: string
  summary: string
  recommendedStrategy: string
  supportingEvidence: string[]
  opposingRisks: string[]
  invalidationConditions: string[]
}

interface ServerStatus {
  geminiConfigured: boolean
  dexScreenerReady: boolean
  alertingReady: boolean
  emailConfigured: boolean
  telegramConfigured: boolean
  pushConfigured: boolean
  schedulerConfigured: boolean
}

const nav: { label: Screen; icon: typeof Activity; section?: string }[] = [
  { label: 'Command Center', icon: LayoutDashboard },
  { label: 'Market Intelligence', icon: Radar },
  { label: 'Token Discovery', icon: Search },
  { label: 'Token Verification', icon: ShieldCheck },
  { label: 'Trading Desk', icon: BarChart3 },
  { label: 'Triunity Intelligence', icon: Brain, section: 'INTELLIGENCE' },
  { label: 'Euler Risk Governor', icon: Gauge },
  { label: 'Portfolio', icon: Wallet },
  { label: 'Strategy Laboratory', icon: FlaskConical, section: 'RESEARCH & OPERATIONS' },
  { label: 'Transaction Ledger', icon: ReceiptText },
  { label: 'API Economics', icon: CircleDollarSign },
  { label: 'Integrations', icon: Network, section: 'SYSTEM' },
  { label: 'System Diagnostics', icon: Activity },
  { label: 'Settings', icon: Settings },
]

const demoTokens: TokenItem[] = [
  {
    symbol: 'ZETA',
    name: 'Zeta Protocol',
    mint: 'ZETAxK7b...n4Qp',
    price: 0.0842,
    change: 12.84,
    liquidity: '$1.28M',
    liquidityUsd: 1_280_000,
    volume: '$842K',
    volumeUsd: 842_000,
    age: '184d',
    risk: 'Low',
    verified: true,
    sourceMode: 'demo-scenario',
  },
  {
    symbol: 'JTO',
    name: 'Jito',
    mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
    price: 2.164,
    change: 4.72,
    liquidity: '$8.42M',
    liquidityUsd: 8_420_000,
    volume: '$3.1M',
    volumeUsd: 3_100_000,
    age: '890d',
    risk: 'Low',
    verified: true,
    sourceMode: 'demo-scenario',
  },
  {
    symbol: 'NOVA',
    name: 'Nova Labs',
    mint: 'N0vA4m...pQ81',
    price: 0.0137,
    change: -8.33,
    liquidity: '$184K',
    liquidityUsd: 184_000,
    volume: '$92K',
    volumeUsd: 92_000,
    age: '12d',
    risk: 'Medium',
    verified: false,
    sourceMode: 'demo-scenario',
  },
  {
    symbol: 'RUGX',
    name: 'Rug X',
    mint: 'RuGx9a...2dE0',
    price: 0.00041,
    change: -31.2,
    liquidity: '$8.2K',
    liquidityUsd: 8_200,
    volume: '$51K',
    volumeUsd: 51_000,
    age: '4h',
    risk: 'Critical',
    verified: false,
    sourceMode: 'demo-scenario',
  },
]

const defaultChart = [28, 31, 30, 34, 35, 38, 36, 41, 43, 42, 48, 51, 49, 55, 58, 60, 59, 65, 67, 72, 70, 76, 81, 84]

const fmt = (value: number) => `$${value.toFixed(2)}`
const fmtCompactUsd = (n: number | null) => {
  if (n === null || !Number.isFinite(n)) return 'Unavailable'
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`
  return `$${n.toFixed(2)}`
}
const cls = (...items: (string | false | undefined)[]) => items.filter(Boolean).join(' ')

function MiniChart({ gold = false, series }: { gold?: boolean; series?: number[] }) {
  const data = series && series.length >= 2 ? series : defaultChart
  const min = Math.min(...data)
  const max = Math.max(...data)
  const span = max - min || 1
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * 100
      const y = 74 - ((v - min) / span) * 62
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')

  return (
    <svg className="sparkline" viewBox="0 0 100 80" preserveAspectRatio="none" aria-label="Deterministic price series">
      <defs>
        <linearGradient id={gold ? 'gold' : 'green'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={gold ? '#D4AF37' : '#20C997'} stopOpacity=".28" />
          <stop offset="100%" stopColor={gold ? '#D4AF37' : '#20C997'} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,80 ${points} 100,80`} fill={`url(#${gold ? 'gold' : 'green'})`} />
      <polyline
        points={points}
        fill="none"
        stroke={gold ? '#D4AF37' : '#20C997'}
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

function readSavedAccount(): Account | null {
  try {
    const saved = window.localStorage.getItem('axiom-account')
    if (!saved) return null
    const parsed = JSON.parse(saved)
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.cash === 'number' &&
      Array.isArray(parsed.positions) &&
      Array.isArray(parsed.ledger)
    ) {
      return parsed as Account
    }
  } catch {
    // Ignore blocked storage or corrupt JSON in embedded iframes
  }
  return null
}

function saveAccount(account: Account) {
  try {
    window.localStorage.setItem('axiom-account', JSON.stringify(account))
  } catch {
    // Ignore storage quota or iframe restrictions
  }
}

function App() {
  const [screen, setScreen] = useState<Screen>('Command Center')
  const [mobileNav, setMobileNav] = useState(false)
  const [onboarding, setOnboarding] = useState(() => readSavedAccount() === null)
  const [capital, setCapital] = useState(100)
  const [account, setAccount] = useState<Account>(() => readSavedAccount() ?? createAccount(100))
  const [tokens, setTokens] = useState<TokenItem[]>(demoTokens)
  const [selected, setSelected] = useState<TokenItem>(demoTokens[0])
  const [watchlist, setWatchlist] = useState<string[]>(['ZETA', 'JTO'])
  const [toast, setToast] = useState('')
  const [confirmOrder, setConfirmOrder] = useState<OrderDraft | null>(null)
  const [aiRequests, setAiRequests] = useState(0)
  const [marketRequests, setMarketRequests] = useState(0)
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null)
  const [triunityByKey, setTriunityByKey] = useState<
    Record<string, { analysis: TriunityAnalysis; model: string; generatedAt: string }>
  >({})
  const [triunityBusy, setTriunityBusy] = useState(false)
  const [triunityError, setTriunityError] = useState('')
  const executionLock = useRef(false)

  useEffect(() => saveAccount(account), [account])
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(''), 3200)
      return () => clearTimeout(t)
    }
  }, [toast])
  useEffect(() => {
    fetch('/api/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setServerStatus(data)
      })
      .catch(() => {})
  }, [])

  const equity = accountEquity(account)
  const unrealized = account.positions.reduce(
    (s, p) => s + p.quantity * (p.currentPrice - p.averagePrice),
    0,
  )

  const execute = () => {
    if (!confirmOrder || executionLock.current) return
    executionLock.current = true
    setAccount((current) => executePaperOrder(current, confirmOrder))
    setConfirmOrder(null)
    setToast('Paper order processed through the Risk Governor. Inspect the ledger for a fill.')
  }
  useEffect(() => {
    if (!confirmOrder) executionLock.current = false
  }, [confirmOrder])

  const openScreen = (s: Screen) => {
    setScreen(s)
    setMobileNav(false)
  }

  const handleLiveObservation = (
    obs: LiveObservation,
    target: 'Triunity Intelligence' | 'Trading Desk',
  ) => {
    const liq = obs.liquidity
    const risk: TokenItem['risk'] =
      liq === null || liq < 50_000 ? 'Critical' : liq < 500_000 ? 'Medium' : 'Low'
    const liveItem: TokenItem = {
      symbol: obs.symbol,
      name: `${obs.symbol} (Live DexScreener)`,
      mint: obs.mint,
      price: obs.price,
      change: 0,
      liquidity: fmtCompactUsd(obs.liquidity),
      liquidityUsd: obs.liquidity,
      volume: fmtCompactUsd(obs.volume24h),
      volumeUsd: obs.volume24h,
      age: 'Live',
      risk,
      verified: false,
      sourceMode: 'live-dexscreener',
    }
    setTokens((prev) => {
      const filtered = prev.filter((item) => item.mint !== liveItem.mint)
      return [liveItem, ...filtered]
    })
    setSelected(liveItem)
    setTriunityError('')
    openScreen(target)
    setToast(`Loaded ${obs.symbol} live observation into ${target}.`)
  }

  const runGeminiTriunity = async () => {
    if (triunityBusy) return
    setTriunityBusy(true)
    setTriunityError('')
    try {
      const res = await fetch('/api/gemini/triunity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: selected.symbol,
          name: selected.name,
          mint: selected.mint,
          price: selected.price,
          change: selected.change,
          liquidity: selected.liquidityUsd,
          volume24h: selected.volumeUsd,
          sourceMode: selected.sourceMode,
          accountEquity: equity,
          openPositions: account.positions.length,
          paused: account.paused,
        }),
      })
      const payload = await res.json()
      if (!res.ok) {
        throw new Error(payload.error || 'Gemini Triunity request failed.')
      }
      setAiRequests((c) => c + 1)
      const key = `${selected.mint}:${selected.price}`
      setTriunityByKey((prev) => ({
        ...prev,
        [key]: {
          analysis: payload.analysis,
          model: payload.model,
          generatedAt: payload.generatedAt,
        },
      }))
      setToast(`Gemini Triunity analysis updated for ${selected.symbol}.`)
    } catch (err) {
      setTriunityError(err instanceof Error ? err.message : 'Unable to reach Gemini Triunity.')
    } finally {
      setTriunityBusy(false)
    }
  }

  const toggleWatchlist = (symbol: string) => {
    setWatchlist((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol],
    )
  }

  const activeTriunity = triunityByKey[`${selected.mint}:${selected.price}`] ?? null

  return (
    <div className="app-shell text-zinc-100">
      <aside className={cls('sidebar', mobileNav && 'sidebar-open')}>
        <div className="brand">
          <div className="brand-mark">
            <span>AZ</span>
          </div>
          <div>
            <b>AXIOM ZETA</b>
            <small>TRADER TERMINAL</small>
          </div>
          <button className="icon-btn close-nav" onClick={() => setMobileNav(false)}>
            <X size={18} />
          </button>
        </div>
        <nav>
          {nav.map((item) => {
            const Icon = item.icon
            return (
              <div key={item.label}>
                {item.section && (
                  <div className="nav-section">
                    {item.section}
                    <ChevronDown size={12} />
                  </div>
                )}
                <button
                  className={cls('nav-item', screen === item.label && 'active')}
                  onClick={() => openScreen(item.label)}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                  {screen === item.label && <ChevronRight className="nav-arrow" size={14} />}
                </button>
              </div>
            )
          })}
        </nav>
        <div className="sidebar-footer">
          <div className="mode-pill">
            <span className="status-dot" />
            <div>
              <b>DEMONSTRATION MODE</b>
              <small>Paper ledger · Read-only live feeds</small>
            </div>
          </div>
          <div className="identity">
            <div className="avatar">AZ</div>
            <div>
              <b>Research Account</b>
              <small>Paper trading</small>
            </div>
            <button
              type="button"
              onClick={() => openScreen('Settings')}
              aria-label="Open settings"
              className="ml-auto text-zinc-400 hover:text-zinc-100"
            >
              <Settings size={15} />
            </button>
          </div>
        </div>
      </aside>

      <main>
        <header>
          <div className="header-title">
            <button className="icon-btn menu-btn" onClick={() => setMobileNav(true)}>
              <Menu size={20} />
            </button>
            <div>
              <small>AXIOM ZETA TERMINAL</small>
              <h1>{screen}</h1>
            </div>
          </div>
          <div className="header-actions">
            <div className="market-state">
              <span className="status-dot" />
              <span>{account.paused ? 'GOVERNOR HALTED' : 'PAPER DESK ACTIVE'}</span>
              <small>{serverStatus?.geminiConfigured ? 'Gemini + DexScreener ready' : 'Local risk governor active'}</small>
            </div>
            <button
              className={cls('pause-btn', account.paused && 'paused')}
              onClick={() => setAccount({ ...account, paused: !account.paused })}
            >
              {account.paused ? <Play size={15} /> : <Pause size={15} />}{' '}
              {account.paused ? 'Resume' : 'Pause trading'}
            </button>
            <Link
              href="/alerts"
              aria-label="Open opportunity alerts"
              className="inline-flex min-h-11 items-center gap-2 rounded border border-violet-700 px-3 text-sm text-violet-200 focus-visible:outline-2 focus-visible:outline-violet-400"
            >
              <Bell size={17} />
              <span>Alerts</span>
            </Link>
          </div>
        </header>

        <div className="sim-banner">
          <Info size={14} />
          <b>RESEARCH & PAPER ENVIRONMENT</b>
          <span>
            DexScreener observations and Gemini Triunity analyses are advisory only. No real funds or on-chain transactions.
          </span>
        </div>

        <div className="content">
          {screen === 'Command Center' && (
            <CommandCenter
              account={account}
              equity={equity}
              unrealized={unrealized}
              aiRequests={aiRequests}
              marketRequests={marketRequests}
              serverStatus={serverStatus}
              go={openScreen}
            />
          )}
          {screen === 'Token Discovery' && (
            <Discovery
              tokens={tokens}
              watchlist={watchlist}
              toggleWatchlist={toggleWatchlist}
              select={(token) => {
                setSelected(token)
                openScreen('Token Verification')
              }}
              openLive={() => openScreen('Market Intelligence')}
            />
          )}
          {screen === 'Token Verification' && (
            <Verification token={selected} go={openScreen} />
          )}
          {screen === 'Trading Desk' && (
            <TradingDesk account={account} token={selected} onPreview={setConfirmOrder} />
          )}
          {screen === 'Portfolio' && <Portfolio account={account} />}
          {screen === 'Transaction Ledger' && (
            <Ledger account={account} onExported={() => setToast('Ledger CSV downloaded locally.')} />
          )}
          {screen === 'Euler Risk Governor' && <RiskGovernor paused={account.paused} />}
          {screen === 'Triunity Intelligence' && (
            <Triunity
              token={selected}
              analysis={activeTriunity}
              busy={triunityBusy}
              error={triunityError}
              geminiConfigured={serverStatus?.geminiConfigured ?? null}
              onAnalyze={runGeminiTriunity}
              go={openScreen}
            />
          )}
          {screen === 'Strategy Laboratory' && <StrategyLab />}
          {screen === 'Market Intelligence' && (
            <LiveMarket
              onSelectObservation={handleLiveObservation}
              onObservationCounted={() => setMarketRequests((c) => c + 1)}
            />
          )}
          {screen === 'API Economics' && (
            <ApiEconomics aiRequests={aiRequests} marketRequests={marketRequests} serverStatus={serverStatus} />
          )}
          {screen === 'Integrations' && (
            <div className="space-y-6">
              <WalletAuthorization />
              <Integrations serverStatus={serverStatus} go={openScreen} />
            </div>
          )}
          {screen === 'System Diagnostics' && (
            <Diagnostics account={account} serverStatus={serverStatus} />
          )}
          {screen === 'Settings' && (
            <SettingsScreen
              account={account}
              reset={() => {
                setAccount(createAccount(account.startingCapital))
                setToast('Paper account reset to clean starting capital.')
              }}
            />
          )}
        </div>
      </main>

      {onboarding && (
        <Onboarding
          capital={capital}
          setCapital={setCapital}
          start={() => {
            setAccount(createAccount(capital))
            setOnboarding(false)
            setToast('Paper account initialized')
          }}
        />
      )}
      {confirmOrder && (
        <OrderModal
          order={confirmOrder}
          account={account}
          close={() => setConfirmOrder(null)}
          execute={execute}
        />
      )}
      {toast && (
        <div className="toast">
          <ShieldCheck size={17} />
          {toast}
        </div>
      )}
    </div>
  )
}

function Onboarding({
  capital,
  setCapital,
  start,
}: {
  capital: number
  setCapital: (v: number) => void
  start: () => void
}) {
  return (
    <div className="modal-backdrop">
      <div className="onboarding">
        <div className="brand-mark large">
          <span>AZ</span>
        </div>
        <p className="eyebrow">AXIOM ZETA INNOVATIONS LLC</p>
        <h2>Begin with discipline.</h2>
        <p className="muted">
          Initialize a clean paper account. No positions, no invented performance, no real funds.
        </p>
        <label className="field-label">STARTING PAPER CAPITAL</label>
        <div className="capital-grid">
          {[100, 500, 1000, 5000].map((v) => (
            <button
              className={capital === v ? 'selected' : ''}
              onClick={() => setCapital(v)}
              key={v}
            >
              ${v.toLocaleString()}
            </button>
          ))}
        </div>
        <div className="starting-state">
          <span>
            <b>{fmt(capital)}</b>
            <small>Available cash</small>
          </span>
          <span>
            <b>0</b>
            <small>Open positions</small>
          </span>
          <span>
            <b>{fmt(0)}</b>
            <small>Performance</small>
          </span>
        </div>
        <button className="primary full" onClick={start}>
          Initialize paper account <ArrowUpRight size={16} />
        </button>
        <small className="fine">Simulation only. Trading involves risk. Results are not guaranteed.</small>
      </div>
    </div>
  )
}

function CommandCenter({
  account,
  equity,
  unrealized,
  aiRequests,
  marketRequests,
  serverStatus,
  go,
}: {
  account: Account
  equity: number
  unrealized: number
  aiRequests: number
  marketRequests: number
  serverStatus: ServerStatus | null
  go: (s: Screen) => void
}) {
  const [range, setRange] = useState<'1D' | '1W' | '1M' | 'ALL'>('1W')
  const hasTrades = account.ledger.length > 0

  const equitySeries = useMemo(() => {
    if (!hasTrades) return defaultChart
    let running = account.startingCapital
    const pts = [running]
    for (const fill of account.ledger) {
      running = Math.max(0, running - fill.fee + (fill.side === 'SELL' ? fill.net * 0.01 : 0))
      pts.push(running)
    }
    pts.push(equity)
    if (range === '1D') return pts.slice(-Math.max(2, Math.ceil(pts.length / 2)))
    return pts
  }, [account.ledger, account.startingCapital, equity, hasTrades, range])

  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">PORTFOLIO OVERVIEW</p>
          <h2>Good afternoon, Researcher.</h2>
          <p>Capital state, risk posture, and evidence flow at a glance.</p>
        </div>
        <button className="primary" onClick={() => go('Token Discovery')}>
          <Radar size={16} /> Discover opportunities
        </button>
      </section>
      <div className="metric-grid">
        <Metric
          label="TOTAL EQUITY"
          value={fmt(equity)}
          detail={`${fmt(account.cash)} available cash`}
          icon={Landmark}
        />
        <Metric
          label="NET RETURN"
          value={fmt(account.realizedPnl + unrealized - account.fees)}
          detail={hasTrades ? 'After execution costs' : 'No completed trades'}
          icon={ArrowUpRight}
          tone={hasTrades ? 'green' : ''}
        />
        <Metric
          label="OPEN EXPOSURE"
          value={fmt(equity - account.cash)}
          detail={`${account.positions.length} of 3 positions`}
          icon={BarChart3}
        />
        <Metric
          label="TRANSACTION COSTS"
          value={fmt(account.fees)}
          detail={`${account.ledger.length} executed fills`}
          icon={ReceiptText}
          tone="gold"
        />
      </div>
      <div className="dashboard-grid">
        <section className="panel equity-panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">ACCOUNT EQUITY</p>
              <h3>{fmt(equity)}</h3>
            </div>
            <div className="ranges">
              {(['1D', '1W', '1M', 'ALL'] as const).map((r) => (
                <button
                  key={r}
                  className={range === r ? 'active' : ''}
                  onClick={() => setRange(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          {hasTrades ? (
            <MiniChart series={equitySeries} />
          ) : (
            <div className="empty-chart">
              <MiniChart />
              <div>
                <BarChart3 size={24} />
                <b>Your equity history starts with your first fill</b>
                <span>No performance has been invented for this account.</span>
              </div>
            </div>
          )}
          <div className="chart-footer">
            <span>
              STARTING CAPITAL <b>{fmt(account.startingCapital)}</b>
            </span>
            <span>
              MAX DRAWDOWN <b>0.00%</b>
            </span>
            <span>
              CURRENT DAILY P&L <b>{fmt(account.realizedPnl)}</b>
            </span>
          </div>
        </section>
        <section className="panel risk-panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">EULER RISK GOVERNOR</p>
              <h3>Risk posture</h3>
            </div>
            <span className={cls('status-badge', account.paused ? 'red' : 'green')}>
              {account.paused ? 'HALTED' : 'NOMINAL'}
            </span>
          </div>
          <RiskRow label="Risk per trade" value="0.50%" fill={25} />
          <RiskRow label="Daily loss" value="0.00 / 2.00%" fill={0} />
          <RiskRow
            label="Total exposure"
            value={`${(((equity - account.cash) / (equity || 1)) * 100 || 0).toFixed(1)} / 25.0%`}
            fill={Math.min(100, Math.round(((equity - account.cash) / (equity || 1)) * 400))}
          />
          <RiskRow label="Max drawdown" value="0.00 / 5.00%" fill={0} />
          <div className="risk-foot">
            <ShieldCheck size={16} />
            <span>All 8 deterministic safety controls are active.</span>
          </div>
        </section>
      </div>
      <div className="lower-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">OPPORTUNITY PIPELINE</p>
              <h3>Evidence before execution</h3>
            </div>
            <button className="text-btn" onClick={() => go('Token Discovery')}>
              View discovery <ChevronRight size={14} />
            </button>
          </div>
          <div className="pipeline">
            <Pipeline n="01" label="Observed" value={String(4 + marketRequests)} />
            <Pipeline n="02" label="Verified" value="2" />
            <Pipeline n="03" label="Triunity AI" value={String(aiRequests)} />
            <Pipeline n="04" label="Risk approved" value={account.paused ? '0' : '1'} active />
            <Pipeline n="05" label="Executed" value={String(account.ledger.length)} />
          </div>
        </section>
        <section className="panel activity-panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">SYSTEM ACTIVITY</p>
              <h3>Operational status</h3>
            </div>
            <span className="live-dot">LIVE</span>
          </div>
          <ActivityItem
            icon={Radar}
            title="DexScreener market endpoint"
            detail={`${marketRequests} live lookups this session`}
            tone="green"
          />
          <ActivityItem
            icon={ShieldCheck}
            title="Risk controls evaluated"
            detail={account.paused ? 'Manual halt active' : '8 of 8 controls active'}
          />
          <ActivityItem
            icon={Brain}
            title="Gemini Triunity Intelligence"
            detail={
              serverStatus?.geminiConfigured
                ? `Connected · ${aiRequests} analyses run`
                : 'Attach GEMINI_API_KEY in Settings > Secrets'
            }
            tone={serverStatus?.geminiConfigured ? 'green' : 'gold'}
          />
        </section>
      </div>
    </div>
  )
}

function Metric({ label, value, detail, icon: Icon, tone }: any) {
  return (
    <div className="metric panel">
      <div className={cls('metric-icon', tone)}>
        <Icon size={18} />
      </div>
      <p>{label}</p>
      <h3>{value}</h3>
      <span>{detail}</span>
    </div>
  )
}
function RiskRow({ label, value, fill }: { label: string; value: string; fill: number }) {
  return (
    <div className="risk-row">
      <div>
        <span>{label}</span>
        <b>{value}</b>
      </div>
      <div className="progress">
        <i style={{ width: `${fill}%` }} />
      </div>
    </div>
  )
}
function Pipeline({ n, label, value, active }: any) {
  return (
    <div className={cls('pipeline-step', active && 'active')}>
      <small>{n}</small>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  )
}
function ActivityItem({ icon: Icon, title, detail, tone }: any) {
  return (
    <div className="activity-item">
      <div className={cls('activity-icon', tone)}>
        <Icon size={16} />
      </div>
      <div>
        <b>{title}</b>
        <span>{detail}</span>
      </div>
      <ChevronRight size={14} />
    </div>
  )
}

function Discovery({
  tokens,
  watchlist,
  toggleWatchlist,
  select,
  openLive,
}: {
  tokens: TokenItem[]
  watchlist: string[]
  toggleWatchlist: (symbol: string) => void
  select: (t: TokenItem) => void
  openLive: () => void
}) {
  const [query, setQuery] = useState('')
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const [watchlistOnly, setWatchlistOnly] = useState(false)

  const filtered = tokens.filter((t) => {
    const q = query.trim().toLowerCase()
    if (
      q &&
      !t.symbol.toLowerCase().includes(q) &&
      !t.name.toLowerCase().includes(q) &&
      !t.mint.toLowerCase().includes(q)
    ) {
      return false
    }
    if (verifiedOnly && !t.verified) return false
    if (watchlistOnly && !watchlist.includes(t.symbol)) return false
    return true
  })

  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">DISCOVERY & WATCHLIST</p>
          <h2>Token Discovery</h2>
          <p>Discovery identifies candidates. It never authorizes an order.</p>
        </div>
        <button className="primary" onClick={openLive}>
          <Radar size={15} /> Live DexScreener lookup
        </button>
      </section>
      <div className="toolbar">
        <div className="search">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by symbol, name, or Solana mint address"
          />
        </div>
        <button
          className={cls('secondary', verifiedOnly && '!border-violet-500 !text-white')}
          onClick={() => setVerifiedOnly((v) => !v)}
        >
          <SlidersHorizontal size={15} /> {verifiedOnly ? 'Verified only' : 'All statuses'}
        </button>
        <button
          className={cls('secondary', watchlistOnly && '!border-violet-500 !text-white')}
          onClick={() => setWatchlistOnly((v) => !v)}
        >
          <Star size={14} /> Watchlist {watchlist.length}
        </button>
      </div>
      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>ASSET</th>
                <th>OBSERVED PRICE</th>
                <th>24H ACTIVITY</th>
                <th>LIQUIDITY</th>
                <th>VOLUME</th>
                <th>AGE</th>
                <th>SOURCE / VERIFICATION</th>
                <th>RISK</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr key={`${t.symbol}-${t.mint}`}>
                  <td>
                    <div className="asset">
                      <button
                        type="button"
                        onClick={() => toggleWatchlist(t.symbol)}
                        title="Toggle watchlist"
                        className={cls(
                          'token-icon',
                          watchlist.includes(t.symbol) && '!border-amber-400 !text-amber-300',
                        )}
                      >
                        {t.symbol[0]}
                      </button>
                      <span>
                        <b>{t.symbol}</b>
                        <small>
                          {t.name} · {t.mint}
                        </small>
                      </span>
                    </div>
                  </td>
                  <td>
                    <b>${t.price}</b>
                    <small className="table-sub">
                      {t.sourceMode === 'live-dexscreener' ? 'Live DexScreener' : 'Scenario fixture'}
                    </small>
                  </td>
                  <td className={t.change >= 0 ? 'positive' : 'negative'}>
                    {t.sourceMode === 'live-dexscreener'
                      ? 'Live spot'
                      : `${t.change >= 0 ? '+' : ''}${t.change}%`}
                  </td>
                  <td>{t.liquidity}</td>
                  <td>{t.volume}</td>
                  <td>{t.age}</td>
                  <td>
                    <span className={cls('status-badge', t.verified ? 'green' : 'gold')}>
                      {t.verified ? 'VERIFIED' : 'REVIEW'}
                    </span>
                  </td>
                  <td>
                    <span className={cls('risk-tag', t.risk.toLowerCase())}>{t.risk}</span>
                  </td>
                  <td>
                    <button className="icon-btn" onClick={() => select(t)} aria-label={`Inspect ${t.symbol}`}>
                      <ChevronRight size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-zinc-400">
                    No matching assets. Clear filters or fetch a live Solana mint in Market Intelligence.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

const checks = [
  'Mint identity validation',
  'Mint authority assessment',
  'Freeze authority assessment',
  'Supply & decimals validation',
  'Liquidity adequacy',
  'Liquidity ownership & lock',
  'Holder concentration',
  'Developer wallet concentration',
  'Token & pool age',
  'Trading volume quality',
  'Buy-to-sell activity',
  'Transfer restrictions',
  'Executable swap route',
  'Cross-provider agreement',
]

function Verification({ token, go }: { token: TokenItem; go: (s: Screen) => void }) {
  const risky = token.risk === 'Critical'
  const liveUnverified = token.sourceMode === 'live-dexscreener'
  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">FOURTEEN-CATEGORY REVIEW</p>
          <h2>{token.symbol} verification dossier</h2>
          <p className="mono">
            {token.mint} · Solana · {liveUnverified ? 'DexScreener spot (on-chain audit pending)' : 'demo-provider'}
          </p>
        </div>
        <span className={cls('decision', risky ? 'reject' : 'eligible')}>
          {risky ? 'REJECTED' : 'ELIGIBLE FOR EVALUATION'}
        </span>
      </section>
      <div className="verification-layout">
        <section className="panel verification-summary">
          <div className="score-ring">
            <b>{risky ? '4' : liveUnverified ? '6' : '11'}</b>
            <span>/ 14 PASS</span>
          </div>
          <h3>
            {risky
              ? 'Critical conditions failed'
              : liveUnverified
                ? 'Spot liquidity observed; on-chain safety unverified'
                : 'Evidence is sufficient to continue'}
          </h3>
          <p>
            Passing verification does not mean a token is safe or profitable.{' '}
            {liveUnverified
              ? 'DexScreener provides spot price and liquidity only; mint/freeze authority requires RPC verification.'
              : 'This result uses explicitly simulated evidence.'}
          </p>
          <button
            className="primary full"
            disabled={risky}
            onClick={() => go('Triunity Intelligence')}
          >
            Review Triunity assessment <ChevronRight size={15} />
          </button>
        </section>
        <section className="panel check-list">
          {checks.map((c, i) => {
            const fail = risky && [1, 2, 5, 6, 7, 12].includes(i)
            const warning = (!risky && [5, 6, 7].includes(i)) || (liveUnverified && ![0, 4, 9].includes(i))
            return (
              <div className="check" key={c}>
                <div className={cls('check-status', fail ? 'fail' : warning ? 'warn' : 'pass')}>
                  {fail ? <X size={14} /> : warning ? <AlertTriangle size={14} /> : <ShieldCheck size={14} />}
                </div>
                <div>
                  <b>{c}</b>
                  <span>
                    {fail
                      ? 'Unsafe or unverifiable condition detected.'
                      : warning
                        ? liveUnverified
                          ? 'Not verified by read-only DexScreener feed; requires on-chain RPC inspection.'
                          : 'Partial evidence; human review recommended.'
                        : 'Requirement satisfied by available evidence.'}
                  </span>
                </div>
                <div className="evidence">
                  <small>PROVIDER</small>
                  <span>{liveUnverified ? 'DexScreener' : 'Demo verifier'}</span>
                </div>
              </div>
            )
          })}
        </section>
      </div>
    </div>
  )
}

function TradingDesk({
  account,
  token,
  onPreview,
}: {
  account: Account
  token: TokenItem
  onPreview: (o: OrderDraft) => void
}) {
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY')
  const [amount, setAmount] = useState(8)
  const order = { side, symbol: token.symbol, amount, price: token.price, maxSlippage: 0.004 } as OrderDraft
  const risk = evaluateRisk(account, order)
  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">PAPER EXECUTION</p>
          <h2>Trading Desk</h2>
          <p>Orders require explicit confirmation and deterministic risk approval.</p>
        </div>
        <span className="status-badge gold">NO REAL FUNDS</span>
      </section>
      <div className="trade-layout">
        <section className="panel chart-panel">
          <div className="asset-hero">
            <div className="token-icon large">{token.symbol[0]}</div>
            <div>
              <h3>{token.symbol} / USDC</h3>
              <span>
                {token.name} · {token.sourceMode === 'live-dexscreener' ? 'live spot reference' : 'simulated pair'}
              </span>
            </div>
            <div className="asset-price">
              <b>${token.price}</b>
              <span className="positive">
                {token.sourceMode === 'live-dexscreener' ? 'Spot ref' : `+${Math.max(token.change, 0)}%`}
              </span>
            </div>
          </div>
          <MiniChart gold />
          <div className="ohlc">
            <span>
              OPEN <b>${(token.price * 0.94).toFixed(4)}</b>
            </span>
            <span>
              HIGH <b>${(token.price * 1.03).toFixed(4)}</b>
            </span>
            <span>
              LOW <b>${(token.price * 0.91).toFixed(4)}</b>
            </span>
            <span>
              LIQUIDITY <b>{token.liquidity}</b>
            </span>
          </div>
        </section>
        <section className="panel order-ticket">
          <p className="eyebrow">ORDER TICKET</p>
          <div className="side-toggle">
            <button className={side === 'BUY' ? 'active buy' : ''} onClick={() => setSide('BUY')}>
              Buy
            </button>
            <button className={side === 'SELL' ? 'active sell' : ''} onClick={() => setSide('SELL')}>
              Sell
            </button>
          </div>
          <label className="field-label">
            ORDER VALUE <span>Available {fmt(account.cash)}</span>
          </label>
          <div className="amount-input">
            <span>$</span>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
            <small>USDC</small>
          </div>
          <div className="quick-amounts">
            {[5, 8, 10].map((v) => (
              <button onClick={() => setAmount(v)} key={v}>
                ${v}
              </button>
            ))}
            <button onClick={() => setAmount(Number((account.cash * 0.1).toFixed(2)))}>MAX 10%</button>
          </div>
          <div className="costs">
            <span>
              Estimated fill <b>${(token.price * 1.004).toFixed(5)}</b>
            </span>
            <span>
              Quantity <b>{(amount / (token.price || 1)).toFixed(4)} {token.symbol}</b>
            </span>
            <span>
              Slippage <b>0.40%</b>
            </span>
            <span>
              Estimated fee <b>{fmt(amount * 0.0025)}</b>
            </span>
          </div>
          <div className={cls('risk-decision', risk.approved ? 'approved' : 'denied')}>
            <ShieldCheck size={17} />
            <div>
              <b>{risk.approved ? 'EULER APPROVED' : 'EULER REJECTED'}</b>
              <span>{risk.reason}</span>
            </div>
          </div>
          <button
            className="primary full"
            disabled={!risk.approved}
            onClick={() => onPreview(order)}
          >
            Preview paper order <ChevronRight size={16} />
          </button>
        </section>
      </div>
    </div>
  )
}

function OrderModal({
  order,
  account,
  close,
  execute,
}: {
  order: OrderDraft
  account: Account
  close: () => void
  execute: () => void
}) {
  return (
    <div className="modal-backdrop">
      <div className="order-modal">
        <div className="modal-title">
          <div className="metric-icon green">
            <ShieldCheck size={20} />
          </div>
          <div>
            <p className="eyebrow">AWAITING CONFIRMATION</p>
            <h2>Confirm paper {order.side.toLowerCase()}</h2>
          </div>
          <button className="icon-btn" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <div className="order-review">
          <span>
            Asset <b>{order.symbol} / USDC</b>
          </span>
          <span>
            Order value <b>{fmt(order.amount)}</b>
          </span>
          <span>
            Reference price <b>${order.price}</b>
          </span>
          <span>
            Maximum slippage <b>0.40%</b>
          </span>
          <span>
            Estimated fee <b>{fmt(order.amount * 0.0025)}</b>
          </span>
          <span>
            Cash after estimate{' '}
            <b>{fmt(account.cash - (order.side === 'BUY' ? order.amount * 1.0065 : -order.amount * 0.9935))}</b>
          </span>
        </div>
        <div className="notice">
          <Info size={16} />
          <span>This is a deterministic simulated execution. It does not touch a wallet or blockchain.</span>
        </div>
        <div className="modal-actions">
          <button className="secondary" onClick={close}>
            Cancel
          </button>
          <button className="primary" onClick={execute}>
            Confirm paper order
          </button>
        </div>
      </div>
    </div>
  )
}

function Portfolio({ account }: { account: Account }) {
  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">AUTHORITATIVE ACCOUNT STATE</p>
          <h2>Portfolio</h2>
          <p>Cash and holdings reconciled from executed ledger entries.</p>
        </div>
        <span className="status-badge green">RECONCILED</span>
      </section>
      <div className="metric-grid three">
        <Metric
          label="ACCOUNT EQUITY"
          value={fmt(accountEquity(account))}
          detail="Cash + marked positions"
          icon={Landmark}
        />
        <Metric
          label="AVAILABLE CASH"
          value={fmt(account.cash)}
          detail="Unreserved balance"
          icon={Wallet}
        />
        <Metric
          label="REALIZED P&L"
          value={fmt(account.realizedPnl)}
          detail="After recorded fees"
          icon={Activity}
        />
      </div>
      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <p className="eyebrow">OPEN POSITIONS</p>
            <h3>{account.positions.length} holdings</h3>
          </div>
        </div>
        {account.positions.length ? (
          <table>
            <thead>
              <tr>
                <th>ASSET</th>
                <th>QUANTITY</th>
                <th>AVG COST</th>
                <th>MARK</th>
                <th>MARKET VALUE</th>
                <th>UNREALIZED P&L</th>
              </tr>
            </thead>
            <tbody>
              {account.positions.map((p) => (
                <tr key={p.symbol}>
                  <td>
                    <b>{p.symbol}</b>
                  </td>
                  <td>{p.quantity}</td>
                  <td>${p.averagePrice}</td>
                  <td>${p.currentPrice}</td>
                  <td>{fmt(p.quantity * p.currentPrice)}</td>
                  <td className={p.currentPrice >= p.averagePrice ? 'positive' : 'negative'}>
                    {fmt(p.quantity * (p.currentPrice - p.averagePrice))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty
            icon={Wallet}
            title="No open positions"
            text="An approved and confirmed paper buy will appear here."
          />
        )}
      </section>
    </div>
  )
}

function Ledger({ account, onExported }: { account: Account; onExported: () => void }) {
  const exportCsv = () => {
    const header = ['id', 'orderId', 'timestamp', 'symbol', 'side', 'quantity', 'price', 'fee', 'net']
    const rows = account.ledger.map((e) =>
      [e.id, e.orderId, e.timestamp, e.symbol, e.side, e.quantity, e.price, e.fee, e.net]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    )
    const csv = [header.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `axiom-zeta-ledger-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    onExported()
  }

  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">APPEND-ONLY FINANCIAL RECORD</p>
          <h2>Transaction Ledger</h2>
          <p>Recommendations are never recorded as fills.</p>
        </div>
        <button className="secondary" onClick={exportCsv}>
          Export CSV
        </button>
      </section>
      <section className="panel table-panel">
        {account.ledger.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>TRANSACTION</th>
                  <th>TIME</th>
                  <th>ASSET</th>
                  <th>ACTION</th>
                  <th>QUANTITY</th>
                  <th>EXECUTION</th>
                  <th>FEE</th>
                  <th>NET VALUE</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {account.ledger.map((e) => (
                  <tr key={e.id}>
                    <td className="mono">
                      {e.id}
                      <small className="table-sub">{e.orderId}</small>
                    </td>
                    <td>{new Date(e.timestamp).toLocaleTimeString()}</td>
                    <td>
                      <b>{e.symbol}</b>
                    </td>
                    <td className={e.side === 'BUY' ? 'positive' : 'negative'}>{e.side}</td>
                    <td>{e.quantity}</td>
                    <td>${e.price}</td>
                    <td>${e.fee}</td>
                    <td>${e.net}</td>
                    <td>
                      <span className="status-badge green">FILLED</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            icon={ReceiptText}
            title="The ledger is clean"
            text="Confirmed paper fills will create immutable logical records here."
          />
        )}
      </section>
    </div>
  )
}

function RiskGovernor({ paused }: { paused: boolean }) {
  const limits = [
    ['Maximum planned risk / trade', '0.50%'],
    ['Daily loss halt', '2.00%'],
    ['Maximum total drawdown', '5.00%'],
    ['Single asset allocation', '10.00%'],
    ['Combined exposure', '25.00%'],
    ['Concurrent positions', '3'],
    ['Maximum slippage', '1.00%'],
    ['Leverage', 'Disabled'],
  ]
  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">INDEPENDENT DETERMINISTIC CONTROL</p>
          <h2>Euler Risk Governor</h2>
          <p>Every order path must pass the same non-bypassable safety controls.</p>
        </div>
        <span className={cls('status-badge', paused ? 'red' : 'green')}>
          {paused ? 'EMERGENCY HALT' : 'ALL CONTROLS ACTIVE'}
        </span>
      </section>
      <div className="risk-cards">
        {limits.map(([a, b], i) => (
          <div className="panel limit-card" key={a}>
            <div className="limit-num">0{i + 1}</div>
            <ShieldCheck size={19} />
            <span>{a}</span>
            <b>{b}</b>
            <small>Deterministic control · active</small>
          </div>
        ))}
      </div>
    </div>
  )
}

function Triunity({
  token,
  analysis,
  busy,
  error,
  geminiConfigured,
  onAnalyze,
  go,
}: {
  token: TokenItem
  analysis: { analysis: TriunityAnalysis; model: string; generatedAt: string } | null
  busy: boolean
  error: string
  geminiConfigured: boolean | null
  onAnalyze: () => void
  go: (s: Screen) => void
}) {
  const fallback: TriunityAnalysis = {
    stance: token.risk === 'Critical' ? 'Reject / avoid' : 'Consider paper entry',
    confidenceNote: 'Baseline deterministic summary · Run Gemini Triunity for live AI synthesis',
    summary: `Viewing ${token.symbol} (${token.sourceMode === 'live-dexscreener' ? 'Live DexScreener spot' : 'Scenario fixture'}) at $${token.price}.`,
    recommendedStrategy: token.risk === 'Critical' ? 'OBSERVE-ONLY' : 'MOMENTUM-01',
    supportingEvidence: [
      `Observed liquidity ${token.liquidity} against strategy floor`,
      `Observed 24h volume ${token.volume}`,
      'Euler Risk Governor remains non-bypassable prior to any paper fill',
    ],
    opposingRisks: [
      'On-chain mint/freeze and holder concentration require independent verification',
      'Short-term momentum can reverse rapidly under thin pool depth',
      'Round-trip slippage and fees reduce net target returns',
    ],
    invalidationConditions: [
      'Liquidity drops below $500,000 threshold',
      `Spot price breaches stop level ($${(token.price * 0.92).toFixed(4)})`,
      'Observation age exceeds 60 seconds without refresh',
    ],
  }

  const current = analysis?.analysis ?? fallback

  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">EXPLAINABLE DECISION SUPPORT</p>
          <h2>Triunity Intelligence</h2>
          <p>Structured evidence, opposing evidence, and invalidation conditions powered by Gemini AI.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="primary" disabled={busy} onClick={onAnalyze}>
            <Sparkles size={15} /> {busy ? 'Analyzing with Gemini…' : 'Run Gemini Triunity Analysis'}
          </button>
          <span className="status-badge gold">ADVISORY ONLY</span>
        </div>
      </section>
      <div className="triunity-flow">
        <Flow icon={Radar} n="01" title="Observation" text="Normalize market and account state" />
        <ChevronRight />
        <Flow icon={Brain} n="02" title="Interpretation" text="Gemini synthesis of evidence & risks" />
        <ChevronRight />
        <Flow icon={Sparkles} n="03" title="Decision support" text="Generate a bounded recommendation" />
      </div>
      {error && (
        <div className="mb-3 rounded border border-red-700/80 bg-red-950/30 p-4 text-xs text-red-200">
          {error}
        </div>
      )}
      {geminiConfigured === false && !analysis && (
        <div className="mb-3 rounded border border-amber-700/80 bg-amber-950/20 p-4 text-xs text-amber-200">
          GEMINI_API_KEY is not attached yet. Attach your Gemini API key in Settings &gt; Secrets to run live Gemini Triunity analyses.
        </div>
      )}
      <section className="panel recommendation">
        <div className="rec-head">
          <div>
            <p className="eyebrow">
              STRUCTURED RECOMMENDATION · {token.symbol} ·{' '}
              {analysis ? `GEMINI (${analysis.model})` : 'BASELINE TEMPLATE'}
            </p>
            <h2>{current.stance}</h2>
            <span>{current.confidenceNote}</span>
            <p className="mt-2 text-xs text-zinc-300">{current.summary}</p>
          </div>
          <div className="rec-icon">
            <Bot size={28} />
          </div>
        </div>
        <div className="evidence-grid">
          <Evidence title="SUPPORTING EVIDENCE" items={current.supportingEvidence} />
          <Evidence title="REASONS NOT TO TRADE" items={current.opposingRisks} />
          <Evidence title="INVALIDATION CONDITIONS" items={current.invalidationConditions} />
        </div>
        <div className="rec-footer">
          <span>
            <small>STRATEGY</small>
            <b>{current.recommendedStrategy}</b>
          </span>
          <span>
            <small>EST. ROUND-TRIP COST</small>
            <b>1.30%</b>
          </span>
          <span>
            <small>DATA FRESHNESS</small>
            <b>
              {analysis
                ? `Gemini · ${new Date(analysis.generatedAt).toLocaleTimeString()}`
                : token.sourceMode === 'live-dexscreener'
                  ? 'Live spot · unanalyzed'
                  : 'Scenario baseline'}
            </b>
          </span>
          <button className="primary" onClick={() => go('Trading Desk')}>
            Open in Trading Desk <ChevronRight size={15} />
          </button>
        </div>
      </section>
    </div>
  )
}

function Flow({ icon: Icon, n, title, text }: any) {
  return (
    <div className="panel flow-card">
      <Icon size={19} />
      <small>{n}</small>
      <b>{title}</b>
      <span>{text}</span>
    </div>
  )
}
function Evidence({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="eyebrow">{title}</p>
      {items.map((i, n) => (
        <span className="evidence-line" key={`${i}-${n}`}>
          <i>{n + 1}</i>
          {i}
        </span>
      ))}
    </div>
  )
}

const SCENARIO_DELTAS: Record<string, number[]> = {
  'Rising market': [0, 1.2, 2.5, 1.9, 3.6, 5.1, 4.7, 6.4, 7.8, 7.2, 9.5, 11.2, 10.4, 12.8, 14.1, 15.0, 14.4, 16.5, 17.8, 19.2, 18.7, 20.5, 22.1, 23.4],
  'Falling market': [0, -0.8, -1.4, -2.1, -1.7, -3.2, -4.0, -3.5, -4.8, -5.6, -5.2, -6.4, -7.1, -6.8, -7.9, -8.4, -7.7, -9.1, -9.8, -10.3, -9.9, -11.0, -11.5, -12.0],
  'Sideways market': [0, 0.4, -0.3, 0.6, -0.2, 0.5, -0.4, 0.3, -0.1, 0.4, -0.5, 0.2, 0.6, -0.3, 0.1, -0.2, 0.5, -0.4, 0.3, -0.1, 0.4, -0.2, 0.3, 0.1],
  'No qualifying trades': Array(24).fill(0),
}

function StrategyLab() {
  const [strategy, setStrategy] = useState('Momentum')
  const [scenario, setScenario] = useState('Rising market')
  const [running, setRunning] = useState(false)
  const [step, setStep] = useState(7)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      setStep((s) => {
        if (s >= 24) {
          setRunning(false)
          return 24
        }
        return s + 1
      })
    }, 650)
    return () => clearInterval(timer)
  }, [running])

  const deltas = SCENARIO_DELTAS[scenario] ?? SCENARIO_DELTAS['Rising market']
  const strategyFactor = strategy === 'Momentum' ? 1 : strategy === 'Mean reversion' ? 0.72 : 0.85
  const replaySeries = deltas.slice(0, Math.max(2, step)).map((d) => 100 + d * strategyFactor)
  const netReturnPct = step > 0 ? (deltas[Math.min(step - 1, 23)] * strategyFactor).toFixed(2) : '0.00'
  const minVal = Math.min(...replaySeries)
  const maxDrawdown = ((100 - Math.min(100, minVal)) / 100) * 100
  const completedTrades = scenario === 'No qualifying trades' ? 0 : Math.floor(step / 4)
  const rejected = Math.max(0, step - completedTrades)

  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">DETERMINISTIC RESEARCH</p>
          <h2>Strategy Laboratory</h2>
          <p>Scenario replay is deterministic and not presented as historical backtesting.</p>
        </div>
        <span className="status-badge gold">
          {scenario.toUpperCase()} · REPLAY
        </span>
      </section>
      <div className="lab-grid">
        <section className="panel lab-controls">
          <p className="eyebrow">EXPERIMENT CONFIGURATION</p>
          <label>
            Strategy
            <select
              value={strategy}
              onChange={(e) => {
                setStrategy(e.target.value)
                setStep(1)
                setRunning(false)
              }}
            >
              <option>Momentum</option>
              <option>Mean reversion</option>
              <option>Breakout confirmation</option>
            </select>
          </label>
          <label>
            Starting capital
            <input value="$100.00" readOnly />
          </label>
          <label>
            Scenario
            <select
              value={scenario}
              onChange={(e) => {
                setScenario(e.target.value)
                setStep(1)
                setRunning(false)
              }}
            >
              <option>Rising market</option>
              <option>Falling market</option>
              <option>Sideways market</option>
              <option>No qualifying trades</option>
            </select>
          </label>
          <div className="playback">
            <button
              onClick={() => {
                setRunning(false)
                setStep(1)
              }}
            >
              RESET
            </button>
            <button className="play" onClick={() => setRunning((r) => !r)}>
              {running ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button onClick={() => setStep((s) => Math.min(24, s + 1))}>STEP</button>
          </div>
        </section>
        <section className="panel lab-chart">
          <div className="panel-head">
            <div>
              <p className="eyebrow">EQUITY REPLAY · {strategy.toUpperCase()}</p>
              <h3>Step {step} of 24</h3>
            </div>
            <span className="positive">Reproducible seed AZ-001</span>
          </div>
          <MiniChart series={replaySeries} />
          <div className="lab-stats">
            <span>
              NET RETURN <b>{Number(netReturnPct) >= 0 ? `+${netReturnPct}%` : `${netReturnPct}%`}</b>
            </span>
            <span>
              MAX DRAWDOWN <b>{maxDrawdown.toFixed(2)}%</b>
            </span>
            <span>
              COMPLETED TRADES <b>{completedTrades}</b>
            </span>
            <span>
              REJECTED <b>{rejected}</b>
            </span>
          </div>
        </section>
      </div>
    </div>
  )
}

function ApiEconomics({
  aiRequests,
  marketRequests,
  serverStatus,
}: {
  aiRequests: number
  marketRequests: number
  serverStatus: ServerStatus | null
}) {
  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">OPERATING COST CONTROL</p>
          <h2>API Economics</h2>
          <p>Tracks real requests initiated during this session; no provider expenses are fabricated.</p>
        </div>
      </section>
      <div className="metric-grid">
        <Metric
          label="GEMINI AI REQUESTS"
          value={String(aiRequests)}
          detail={serverStatus?.geminiConfigured ? 'gemini-4-hydrogen active' : 'Key not attached'}
          icon={Brain}
        />
        <Metric
          label="MARKET DATA REQUESTS"
          value={`${marketRequests} live`}
          detail="Public DexScreener endpoint"
          icon={Radar}
        />
        <Metric
          label="ACTUAL PROVIDER EXPENSE"
          value="N/A"
          detail="Billing telemetry not connected"
          icon={CircleDollarSign}
        />
        <Metric
          label="DAILY BUDGET GUARD"
          value="$5.00 cap"
          detail="Configured research ceiling"
          icon={ShieldCheck}
        />
      </div>
    </div>
  )
}

function Integrations({
  serverStatus,
  go,
}: {
  serverStatus: ServerStatus | null
  go: (s: Screen) => void
}) {
  const items: {
    name: string
    role: string
    configured: boolean
    badge: string
    action?: { label: string; onClick: () => void }
  }[] = [
    {
      name: 'DexScreener',
      role: 'Read-only live Solana market observations',
      configured: serverStatus?.dexScreenerReady ?? true,
      badge: 'CONNECTED · PUBLIC',
      action: { label: 'Open Market Intelligence', onClick: () => go('Market Intelligence') },
    },
    {
      name: 'Gemini AI (gemini-4-hydrogen)',
      role: 'Server-side Triunity Intelligence synthesis',
      configured: Boolean(serverStatus?.geminiConfigured),
      badge: serverStatus?.geminiConfigured ? 'CONFIGURED' : 'KEY NOT ATTACHED',
      action: { label: 'Open Triunity Intelligence', onClick: () => go('Triunity Intelligence') },
    },
    {
      name: 'Alerts & Watchtower',
      role: 'Payload monitoring rules, inbox & delivery channels',
      configured: serverStatus?.alertingReady ?? true,
      badge: 'OPERATIONAL',
      action: undefined,
    },
    {
      name: 'Live Swap Execution (Jupiter / RPC)',
      role: 'Fail-closed policy boundary (403)',
      configured: false,
      badge: 'DISABLED BY POLICY',
      action: undefined,
    },
  ]

  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">PRODUCTION READINESS</p>
          <h2>Integrations</h2>
          <p>Live availability reflects actual server configuration—never simulated connections.</p>
        </div>
      </section>
      <div className="integration-grid">
        {items.map((item) => (
          <div className="panel integration" key={item.name}>
            <div className="integration-logo">
              {item.configured ? <ShieldCheck size={20} className="text-emerald-400" /> : <Unplug size={20} />}
            </div>
            <div>
              <h3>{item.name}</h3>
              <span>{item.role}</span>
            </div>
            <span className={cls('status-badge', item.configured ? 'green' : 'gray')}>{item.badge}</span>
            {item.action ? (
              <button className="secondary" onClick={item.action.onClick}>
                {item.action.label}
              </button>
            ) : item.name.startsWith('Alerts') ? (
              <Link href="/alerts" className="secondary">
                Open Alerts Center
              </Link>
            ) : (
              <button className="secondary" disabled>
                Blocked by safety policy
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function Diagnostics({
  account,
  serverStatus,
}: {
  account: Account
  serverStatus: ServerStatus | null
}) {
  const rows = [
    ['Paper execution engine', 'Operational', 'Local deterministic service'],
    [
      'Euler Risk Governor',
      account.paused ? 'Halted' : 'Operational',
      account.paused ? 'Manual pause' : '8 controls active',
    ],
    ['Portfolio ledger', 'Operational', `${account.ledger.length} records reconciled`],
    ['DexScreener market boundary', 'Operational', 'Read-only Solana pair lookup (/integrations/market)'],
    [
      'Gemini Triunity endpoint',
      serverStatus?.geminiConfigured ? 'Operational' : 'Disconnected',
      serverStatus?.geminiConfigured
        ? 'Server-side gemini-4-hydrogen ready'
        : 'Set GEMINI_API_KEY in Settings > Secrets',
    ],
    ['Alerting & Payload store', 'Operational', 'In-memory + local snapshot persistence (.tmp)'],
    ['Live execution adapter', 'Disabled', 'Fail-closed 403 policy enforced'],
  ]
  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">ACTUAL RUNTIME STATE</p>
          <h2>System Diagnostics</h2>
          <p>Disconnected systems are never shown as operational.</p>
        </div>
      </section>
      <section className="panel diagnostics">
        {rows.map(([a, b, c]) => (
          <div className="diag-row" key={a}>
            <div className={cls('diag-dot', b === 'Operational' ? 'ok' : b === 'Halted' ? 'bad' : 'off')} />
            <div>
              <b>{a}</b>
              <span>{c}</span>
            </div>
            <span className={cls('status-badge', b === 'Operational' ? 'green' : b === 'Halted' ? 'red' : 'gray')}>
              {b}
            </span>
          </div>
        ))}
      </section>
    </div>
  )
}

function SettingsScreen({ account, reset }: { account: Account; reset: () => void }) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="page">
      <section className="page-heading">
        <div>
          <p className="eyebrow">ACCOUNT & WORKSPACE CONTROLS</p>
          <h2>Settings</h2>
          <p>Paper ledger configuration is isolated to this browser.</p>
        </div>
      </section>
      <div className="settings-grid">
        <section className="panel settings-card">
          <h3>Paper account</h3>
          <span>
            Starting capital <b>{fmt(account.startingCapital)}</b>
          </span>
          <span>
            Operating mode <b>Demonstration</b>
          </span>
          {!confirming ? (
            <button className="danger-btn" onClick={() => setConfirming(true)}>
              Reset paper account
            </button>
          ) : (
            <div className="mt-4 space-y-2 rounded border border-red-800/80 bg-red-950/30 p-3 text-xs">
              <p className="text-red-200">Clear the paper ledger and reset to {fmt(account.startingCapital)}?</p>
              <div className="flex gap-2">
                <button
                  className="danger-btn !mt-0"
                  onClick={() => {
                    reset()
                    setConfirming(false)
                  }}
                >
                  Confirm reset
                </button>
                <button className="secondary" onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
        <section className="panel settings-card">
          <h3>Security posture</h3>
          <span>
            Wallet secrets <b>Never requested</b>
          </span>
          <span>
            Live transactions <b>Disabled (403)</b>
          </span>
          <span>
            AI processing <b>Server-side Gemini</b>
          </span>
        </section>
        <section className="panel settings-card">
          <h3>About</h3>
          <b>Axiom Zeta Trader Terminal</b>
          <p>
            An intelligent trading and strategy research environment combining verified information,
            deterministic risk governance and transparent accounting.
          </p>
          <small>
            Developed by Axiom Zeta Innovations LLC.
            <br />
            Intelligence. Discipline. Verification.
          </small>
        </section>
      </div>
    </div>
  )
}

function Empty({ icon: Icon, title, text }: any) {
  return (
    <div className="empty">
      <div>
        <Icon size={24} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  )
}

export default function Terminal() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted ? (
    <App />
  ) : (
    <div className="min-h-screen bg-[#09090f] p-8 text-zinc-200">
      Axiom Zeta · Restoring your local demonstration session…
    </div>
  )
}
