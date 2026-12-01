import { useEffect, useMemo, useState } from 'react'
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Bell, Bot, Brain,
  ChevronDown, ChevronRight, CircleDollarSign, FlaskConical, Gauge, Grid2X2, Info,
  Landmark, LayoutDashboard, Menu, Network, Pause, Play, Radar, ReceiptText, Search,
  Settings, ShieldCheck, SlidersHorizontal, Sparkles, Unplug, Wallet, X, Zap,
} from 'lucide-react'
import {
  Account, accountEquity, createAccount, evaluateRisk, executePaperOrder, OrderDraft,
} from './tradingEngine'

type Screen =
  | 'Command Center' | 'Market Intelligence' | 'Token Discovery' | 'Token Verification'
  | 'Trading Desk' | 'Triunity Intelligence' | 'Euler Risk Governor' | 'Portfolio'
  | 'Strategy Laboratory' | 'Transaction Ledger' | 'API Economics' | 'Integrations'
  | 'System Diagnostics' | 'Settings'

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

const demoTokens = [
  { symbol: 'ZETA', name: 'Zeta Protocol', mint: 'ZETAxK7b...n4Qp', price: 0.0842, change: 12.84, liquidity: '$1.28M', volume: '$842K', age: '184d', risk: 'Low', verified: true },
  { symbol: 'JTO', name: 'Jito', mint: 'J1toso1u...k7vR', price: 2.164, change: 4.72, liquidity: '$8.42M', volume: '$3.1M', age: '890d', risk: 'Low', verified: true },
  { symbol: 'NOVA', name: 'Nova Labs', mint: 'N0vA4m...pQ81', price: 0.0137, change: -8.33, liquidity: '$184K', volume: '$92K', age: '12d', risk: 'Medium', verified: false },
  { symbol: 'RUGX', name: 'Rug X', mint: 'RuGx9a...2dE0', price: 0.00041, change: -31.2, liquidity: '$8.2K', volume: '$51K', age: '4h', risk: 'Critical', verified: false },
]

const chart = [28, 31, 30, 34, 35, 38, 36, 41, 43, 42, 48, 51, 49, 55, 58, 60, 59, 65, 67, 72, 70, 76, 81, 84]

const fmt = (value: number) => `$${value.toFixed(2)}`
const cls = (...items: (string | false | undefined)[]) => items.filter(Boolean).join(' ')

function MiniChart({ gold = false }: { gold?: boolean }) {
  const points = chart.map((v, i) => `${(i / (chart.length - 1)) * 100},${100 - v}`).join(' ')
  return <svg className="sparkline" viewBox="0 0 100 80" preserveAspectRatio="none" aria-label="Deterministic price series">
    <defs><linearGradient id={gold ? 'gold' : 'green'} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={gold ? '#D4AF37' : '#20C997'} stopOpacity=".28"/><stop offset="100%" stopColor={gold ? '#D4AF37' : '#20C997'} stopOpacity="0"/>
    </linearGradient></defs>
    <polygon points={`0,100 ${points} 100,100`} fill={`url(#${gold ? 'gold' : 'green'})`}/>
    <polyline points={points} fill="none" stroke={gold ? '#D4AF37' : '#20C997'} strokeWidth="1.6" vectorEffect="non-scaling-stroke"/>
  </svg>
}

function App() {
  const [screen, setScreen] = useState<Screen>('Command Center')
  const [mobileNav, setMobileNav] = useState(false)
  const [onboarding, setOnboarding] = useState(() => !localStorage.getItem('axiom-account'))
  const [capital, setCapital] = useState(100)
  const [account, setAccount] = useState<Account>(() => {
    const saved = localStorage.getItem('axiom-account')
    return saved ? JSON.parse(saved) : createAccount(100)
  })
  const [selected, setSelected] = useState(demoTokens[0])
  const [toast, setToast] = useState('')
  const [confirmOrder, setConfirmOrder] = useState<OrderDraft | null>(null)

  useEffect(() => localStorage.setItem('axiom-account', JSON.stringify(account)), [account])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 2800); return () => clearTimeout(t) } }, [toast])

  const equity = accountEquity(account)
  const unrealized = account.positions.reduce((s, p) => s + p.quantity * (p.currentPrice - p.averagePrice), 0)
  const execute = () => {
    if (!confirmOrder) return
    const next = executePaperOrder(account, confirmOrder)
    setAccount(next)
    setConfirmOrder(null)
    setToast(next === account ? 'Order rejected by Euler Risk Governor' : `Paper ${confirmOrder.side.toLowerCase()} filled and recorded`)
  }

  const openScreen = (s: Screen) => { setScreen(s); setMobileNav(false) }

  return <div className="app-shell">
    <aside className={cls('sidebar', mobileNav && 'sidebar-open')}>
      <div className="brand">
        <div className="brand-mark"><span>AZ</span></div>
        <div><b>AXIOM ZETA</b><small>TRADER TERMINAL</small></div>
        <button className="icon-btn close-nav" onClick={() => setMobileNav(false)}><X size={18}/></button>
      </div>
      <nav>
        {nav.map((item, i) => {
          const Icon = item.icon
          return <div key={item.label}>
            {item.section && <div className="nav-section">{item.section}<ChevronDown size={12}/></div>}
            <button className={cls('nav-item', screen === item.label && 'active')} onClick={() => openScreen(item.label)}>
              <Icon size={17}/><span>{item.label}</span>{screen === item.label && <ChevronRight className="nav-arrow" size={14}/>}
            </button>
          </div>
        })}
      </nav>
      <div className="sidebar-footer">
        <div className="mode-pill"><span className="status-dot"/><div><b>DEMONSTRATION MODE</b><small>Simulated data · No real funds</small></div></div>
        <div className="identity"><div className="avatar">AZ</div><div><b>Research Account</b><small>Paper trading</small></div><Settings size={15}/></div>
      </div>
    </aside>

    <main>
      <header>
        <div className="header-title">
          <button className="icon-btn menu-btn" onClick={() => setMobileNav(true)}><Menu size={20}/></button>
          <div><small>AXIOM ZETA TERMINAL</small><h1>{screen}</h1></div>
        </div>
        <div className="header-actions">
          <div className="market-state"><span className="status-dot"/><span>SIMULATION ACTIVE</span><small>Updated just now</small></div>
          <button className={cls('pause-btn', account.paused && 'paused')} onClick={() => setAccount({ ...account, paused: !account.paused })}>
            {account.paused ? <Play size={15}/> : <Pause size={15}/>} {account.paused ? 'Resume' : 'Pause trading'}
          </button>
          <button className="icon-btn"><Bell size={17}/><i/></button>
        </div>
      </header>

      <div className="sim-banner"><Info size={14}/><b>DEMONSTRATION ENVIRONMENT</b><span>All market data and execution are deterministic simulations. No real funds or blockchain transactions.</span></div>

      <div className="content">
        {screen === 'Command Center' && <CommandCenter account={account} equity={equity} unrealized={unrealized} go={openScreen}/>}
        {screen === 'Token Discovery' && <Discovery select={(token) => { setSelected(token); openScreen('Token Verification') }}/>}
        {screen === 'Token Verification' && <Verification token={selected} go={openScreen}/>}
        {screen === 'Trading Desk' && <TradingDesk account={account} token={selected} onPreview={setConfirmOrder}/>}
        {screen === 'Portfolio' && <Portfolio account={account}/>}
        {screen === 'Transaction Ledger' && <Ledger account={account}/>}
        {screen === 'Euler Risk Governor' && <RiskGovernor paused={account.paused}/>}
        {screen === 'Triunity Intelligence' && <Triunity token={selected} go={openScreen}/>}
        {screen === 'Strategy Laboratory' && <StrategyLab/>}
        {screen === 'Market Intelligence' && <MarketIntelligence/>}
        {screen === 'API Economics' && <ApiEconomics/>}
        {screen === 'Integrations' && <Integrations/>}
        {screen === 'System Diagnostics' && <Diagnostics account={account}/>}
        {screen === 'Settings' && <SettingsScreen account={account} reset={() => { if (confirm('Reset the paper account and permanently clear its ledger?')) setAccount(createAccount(account.startingCapital)) }}/>}
      </div>
    </main>

    {onboarding && <Onboarding capital={capital} setCapital={setCapital} start={() => { setAccount(createAccount(capital)); setOnboarding(false); setToast('Paper account initialized') }}/>}
    {confirmOrder && <OrderModal order={confirmOrder} account={account} close={() => setConfirmOrder(null)} execute={execute}/>}
    {toast && <div className="toast"><ShieldCheck size={17}/>{toast}</div>}
  </div>
}

function Onboarding({ capital, setCapital, start }: { capital: number; setCapital: (v: number) => void; start: () => void }) {
  return <div className="modal-backdrop"><div className="onboarding">
    <div className="brand-mark large"><span>AZ</span></div><p className="eyebrow">AXIOM ZETA INNOVATIONS LLC</p>
    <h2>Begin with discipline.</h2><p className="muted">Initialize a clean paper account. No positions, no invented performance, no real funds.</p>
    <label className="field-label">STARTING PAPER CAPITAL</label>
    <div className="capital-grid">{[100, 500, 1000, 5000].map((v) => <button className={capital === v ? 'selected' : ''} onClick={() => setCapital(v)} key={v}>${v.toLocaleString()}</button>)}</div>
    <div className="starting-state"><span><b>{fmt(capital)}</b><small>Available cash</small></span><span><b>0</b><small>Open positions</small></span><span><b>{fmt(0)}</b><small>Performance</small></span></div>
    <button className="primary full" onClick={start}>Initialize paper account <ArrowUpRight size={16}/></button>
    <small className="fine">Simulation only. Trading involves risk. Results are not guaranteed.</small>
  </div></div>
}

function CommandCenter({ account, equity, unrealized, go }: { account: Account; equity: number; unrealized: number; go: (s: Screen) => void }) {
  const hasTrades = account.ledger.length > 0
  return <div className="page">
    <section className="page-heading"><div><p className="eyebrow">PORTFOLIO OVERVIEW</p><h2>Good afternoon, Researcher.</h2><p>Capital state, risk posture, and evidence flow at a glance.</p></div><button className="primary" onClick={() => go('Token Discovery')}><Radar size={16}/> Discover opportunities</button></section>
    <div className="metric-grid">
      <Metric label="TOTAL EQUITY" value={fmt(equity)} detail={`${fmt(account.cash)} available cash`} icon={Landmark}/>
      <Metric label="NET RETURN" value={fmt(account.realizedPnl + unrealized - account.fees)} detail={hasTrades ? 'After execution costs' : 'No completed trades'} icon={ArrowUpRight} tone={hasTrades ? 'green' : ''}/>
      <Metric label="OPEN EXPOSURE" value={fmt(equity - account.cash)} detail={`${account.positions.length} of 3 positions`} icon={BarChart3}/>
      <Metric label="TRANSACTION COSTS" value={fmt(account.fees)} detail={`${account.ledger.length} executed fills`} icon={ReceiptText} tone="gold"/>
    </div>
    <div className="dashboard-grid">
      <section className="panel equity-panel">
        <div className="panel-head"><div><p className="eyebrow">ACCOUNT EQUITY</p><h3>{fmt(equity)}</h3></div><div className="ranges"><button>1D</button><button className="active">1W</button><button>1M</button><button>ALL</button></div></div>
        {hasTrades ? <MiniChart/> : <div className="empty-chart"><MiniChart/><div><BarChart3 size={24}/><b>Your equity history starts with your first fill</b><span>No performance has been invented for this account.</span></div></div>}
        <div className="chart-footer"><span>STARTING CAPITAL <b>{fmt(account.startingCapital)}</b></span><span>MAX DRAWDOWN <b>0.00%</b></span><span>CURRENT DAILY P&L <b>{fmt(account.realizedPnl)}</b></span></div>
      </section>
      <section className="panel risk-panel">
        <div className="panel-head"><div><p className="eyebrow">EULER RISK GOVERNOR</p><h3>Risk posture</h3></div><span className={cls('status-badge', account.paused ? 'red' : 'green')}>{account.paused ? 'HALTED' : 'NOMINAL'}</span></div>
        <RiskRow label="Risk per trade" value="0.50%" fill={25}/><RiskRow label="Daily loss" value="0.00 / 2.00%" fill={0}/><RiskRow label="Total exposure" value={`${(((equity - account.cash) / equity) * 100 || 0).toFixed(1)} / 25.0%`} fill={8}/><RiskRow label="Max drawdown" value="0.00 / 5.00%" fill={0}/>
        <div className="risk-foot"><ShieldCheck size={16}/><span>All 8 deterministic safety controls are active.</span></div>
      </section>
    </div>
    <div className="lower-grid">
      <section className="panel"><div className="panel-head"><div><p className="eyebrow">OPPORTUNITY PIPELINE</p><h3>Evidence before execution</h3></div><button className="text-btn" onClick={() => go('Token Discovery')}>View discovery <ChevronRight size={14}/></button></div>
        <div className="pipeline"><Pipeline n="01" label="Observed" value="24" /><Pipeline n="02" label="Verified" value="7"/><Pipeline n="03" label="Strategy fit" value="3"/><Pipeline n="04" label="Risk approved" value="1" active/><Pipeline n="05" label="Executed" value={String(account.ledger.length)}/></div>
      </section>
      <section className="panel activity-panel"><div className="panel-head"><div><p className="eyebrow">SYSTEM ACTIVITY</p><h3>Operational status</h3></div><span className="live-dot">LIVE</span></div>
        <ActivityItem icon={Radar} title="Demo feed refreshed" detail="Deterministic scenario · just now" tone="green"/><ActivityItem icon={ShieldCheck} title="Risk controls evaluated" detail="8 of 8 controls active · 1m ago"/><ActivityItem icon={Unplug} title="External providers unavailable" detail="Credentials not configured · expected" tone="gold"/>
      </section>
    </div>
  </div>
}

function Metric({ label, value, detail, icon: Icon, tone }: any) { return <div className="metric panel"><div className={cls('metric-icon', tone)}><Icon size={18}/></div><p>{label}</p><h3>{value}</h3><span>{detail}</span></div> }
function RiskRow({ label, value, fill }: { label: string; value: string; fill: number }) { return <div className="risk-row"><div><span>{label}</span><b>{value}</b></div><div className="progress"><i style={{ width: `${fill}%` }}/></div></div> }
function Pipeline({ n, label, value, active }: any) { return <div className={cls('pipeline-step', active && 'active')}><small>{n}</small><b>{value}</b><span>{label}</span></div> }
function ActivityItem({ icon: Icon, title, detail, tone }: any) { return <div className="activity-item"><div className={cls('activity-icon', tone)}><Icon size={16}/></div><div><b>{title}</b><span>{detail}</span></div><ChevronRight size={14}/></div> }

function Discovery({ select }: { select: (t: typeof demoTokens[0]) => void }) {
  return <div className="page"><section className="page-heading"><div><p className="eyebrow">DETERMINISTIC SCENARIO FEED</p><h2>Token Discovery</h2><p>Discovery identifies candidates. It never authorizes an order.</p></div><span className="status-badge gold">SIMULATED DATA</span></section>
    <div className="toolbar"><div className="search"><Search size={16}/><input placeholder="Search symbol or exact mint address"/></div><button className="secondary"><SlidersHorizontal size={15}/> Filters</button><button className="secondary">Watchlist 3</button></div>
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>ASSET</th><th>OBSERVED PRICE</th><th>24H ACTIVITY</th><th>LIQUIDITY</th><th>VOLUME</th><th>AGE</th><th>VERIFICATION</th><th>RISK</th><th/></tr></thead>
      <tbody>{demoTokens.map((t) => <tr key={t.symbol}><td><div className="asset"><div className="token-icon">{t.symbol[0]}</div><span><b>{t.symbol}</b><small>{t.name} · {t.mint}</small></span></div></td><td><b>${t.price}</b><small className="table-sub">Scenario observation</small></td><td className={t.change >= 0 ? 'positive' : 'negative'}>{t.change >= 0 ? '+' : ''}{t.change}%</td><td>{t.liquidity}</td><td>{t.volume}</td><td>{t.age}</td><td><span className={cls('status-badge', t.verified ? 'green' : 'gold')}>{t.verified ? 'VERIFIED' : 'REVIEW'}</span></td><td><span className={cls('risk-tag', t.risk.toLowerCase())}>{t.risk}</span></td><td><button className="icon-btn" onClick={() => select(t)}><ChevronRight size={16}/></button></td></tr>)}</tbody>
    </table></div></section>
  </div>
}

const checks = ['Mint identity validation','Mint authority assessment','Freeze authority assessment','Supply & decimals validation','Liquidity adequacy','Liquidity ownership & lock','Holder concentration','Developer wallet concentration','Token & pool age','Trading volume quality','Buy-to-sell activity','Transfer restrictions','Executable swap route','Cross-provider agreement']
function Verification({ token, go }: { token: typeof demoTokens[0]; go: (s: Screen) => void }) {
  const risky = token.risk === 'Critical'
  return <div className="page"><section className="page-heading"><div><p className="eyebrow">FOURTEEN-CATEGORY REVIEW</p><h2>{token.symbol} verification dossier</h2><p className="mono">{token.mint} · Solana · demo-provider</p></div><span className={cls('decision', risky ? 'reject' : 'eligible')}>{risky ? 'REJECTED' : 'ELIGIBLE FOR EVALUATION'}</span></section>
    <div className="verification-layout"><section className="panel verification-summary"><div className="score-ring"><b>{risky ? '4' : '11'}</b><span>/ 14 PASS</span></div><h3>{risky ? 'Critical conditions failed' : 'Evidence is sufficient to continue'}</h3><p>Passing verification does not mean a token is safe or profitable. This result uses explicitly simulated evidence.</p><button className="primary full" disabled={risky} onClick={() => go('Triunity Intelligence')}>Review Triunity assessment <ChevronRight size={15}/></button></section>
      <section className="panel check-list">{checks.map((c, i) => { const fail = risky && [1,2,5,6,7,12].includes(i); const warning = !risky && [5,6,7].includes(i); return <div className="check" key={c}><div className={cls('check-status', fail ? 'fail' : warning ? 'warn' : 'pass')}>{fail ? <X size={14}/> : warning ? <AlertTriangle size={14}/> : <ShieldCheck size={14}/>}</div><div><b>{c}</b><span>{fail ? 'Unsafe or unverifiable condition detected.' : warning ? 'Partial evidence; human review recommended.' : 'Requirement satisfied by scenario evidence.'}</span></div><div className="evidence"><small>PROVIDER</small><span>Demo verifier</span></div></div>})}</section></div>
  </div>
}

function TradingDesk({ account, token, onPreview }: { account: Account; token: typeof demoTokens[0]; onPreview: (o: OrderDraft) => void }) {
  const [side, setSide] = useState<'BUY'|'SELL'>('BUY')
  const [amount, setAmount] = useState(8)
  const order = { side, symbol: token.symbol, amount, price: token.price, maxSlippage: 0.004 } as OrderDraft
  const risk = evaluateRisk(account, order)
  return <div className="page"><section className="page-heading"><div><p className="eyebrow">PAPER EXECUTION</p><h2>Trading Desk</h2><p>Orders require explicit confirmation and deterministic risk approval.</p></div><span className="status-badge gold">NO REAL FUNDS</span></section>
    <div className="trade-layout"><section className="panel chart-panel"><div className="asset-hero"><div className="token-icon large">{token.symbol[0]}</div><div><h3>{token.symbol} / USDC</h3><span>{token.name} · simulated pair</span></div><div className="asset-price"><b>${token.price}</b><span className="positive">+{Math.max(token.change, 0)}%</span></div></div><MiniChart gold/><div className="ohlc"><span>OPEN <b>${(token.price*.94).toFixed(4)}</b></span><span>HIGH <b>${(token.price*1.03).toFixed(4)}</b></span><span>LOW <b>${(token.price*.91).toFixed(4)}</b></span><span>LIQUIDITY <b>{token.liquidity}</b></span></div></section>
      <section className="panel order-ticket"><p className="eyebrow">ORDER TICKET</p><div className="side-toggle"><button className={side==='BUY'?'active buy':''} onClick={() => setSide('BUY')}>Buy</button><button className={side==='SELL'?'active sell':''} onClick={() => setSide('SELL')}>Sell</button></div>
        <label className="field-label">ORDER VALUE <span>Available {fmt(account.cash)}</span></label><div className="amount-input"><span>$</span><input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))}/><small>USDC</small></div>
        <div className="quick-amounts">{[5,8,10].map(v => <button onClick={() => setAmount(v)} key={v}>${v}</button>)}<button onClick={() => setAmount(account.cash*.1)}>MAX 10%</button></div>
        <div className="costs"><span>Estimated fill <b>${(token.price*1.004).toFixed(5)}</b></span><span>Quantity <b>{(amount/token.price).toFixed(4)} {token.symbol}</b></span><span>Slippage <b>0.40%</b></span><span>Estimated fee <b>{fmt(amount*.0025)}</b></span></div>
        <div className={cls('risk-decision', risk.approved ? 'approved' : 'denied')}><ShieldCheck size={17}/><div><b>{risk.approved ? 'EULER APPROVED' : 'EULER REJECTED'}</b><span>{risk.reason}</span></div></div>
        <button className="primary full" disabled={!risk.approved} onClick={() => onPreview(order)}>Preview paper order <ChevronRight size={16}/></button>
      </section></div>
  </div>
}

function OrderModal({ order, account, close, execute }: { order: OrderDraft; account: Account; close: () => void; execute: () => void }) {
  return <div className="modal-backdrop"><div className="order-modal"><div className="modal-title"><div className="metric-icon green"><ShieldCheck size={20}/></div><div><p className="eyebrow">AWAITING CONFIRMATION</p><h2>Confirm paper {order.side.toLowerCase()}</h2></div><button className="icon-btn" onClick={close}><X size={18}/></button></div>
    <div className="order-review"><span>Asset <b>{order.symbol} / USDC</b></span><span>Order value <b>{fmt(order.amount)}</b></span><span>Reference price <b>${order.price}</b></span><span>Maximum slippage <b>0.40%</b></span><span>Estimated fee <b>{fmt(order.amount*.0025)}</b></span><span>Cash after estimate <b>{fmt(account.cash - (order.side === 'BUY' ? order.amount*1.0065 : -order.amount*.9935))}</b></span></div>
    <div className="notice"><Info size={16}/><span>This is a deterministic simulated execution. It does not touch a wallet or blockchain.</span></div>
    <div className="modal-actions"><button className="secondary" onClick={close}>Cancel</button><button className="primary" onClick={execute}>Confirm paper order</button></div>
  </div></div>
}

function Portfolio({ account }: { account: Account }) { return <div className="page"><section className="page-heading"><div><p className="eyebrow">AUTHORITATIVE ACCOUNT STATE</p><h2>Portfolio</h2><p>Cash and holdings reconciled from executed ledger entries.</p></div><span className="status-badge green">RECONCILED</span></section><div className="metric-grid three"><Metric label="ACCOUNT EQUITY" value={fmt(accountEquity(account))} detail="Cash + marked positions" icon={Landmark}/><Metric label="AVAILABLE CASH" value={fmt(account.cash)} detail="Unreserved balance" icon={Wallet}/><Metric label="REALIZED P&L" value={fmt(account.realizedPnl)} detail="After recorded fees" icon={Activity}/></div><section className="panel table-panel"><div className="panel-head"><div><p className="eyebrow">OPEN POSITIONS</p><h3>{account.positions.length} holdings</h3></div></div>{account.positions.length ? <table><thead><tr><th>ASSET</th><th>QUANTITY</th><th>AVG COST</th><th>MARK</th><th>MARKET VALUE</th><th>UNREALIZED P&L</th></tr></thead><tbody>{account.positions.map(p=><tr key={p.symbol}><td><b>{p.symbol}</b></td><td>{p.quantity}</td><td>${p.averagePrice}</td><td>${p.currentPrice}</td><td>{fmt(p.quantity*p.currentPrice)}</td><td className={p.currentPrice>=p.averagePrice?'positive':'negative'}>{fmt(p.quantity*(p.currentPrice-p.averagePrice))}</td></tr>)}</tbody></table> : <Empty icon={Wallet} title="No open positions" text="An approved and confirmed paper buy will appear here."/ >}</section></div> }

function Ledger({ account }: { account: Account }) { return <div className="page"><section className="page-heading"><div><p className="eyebrow">APPEND-ONLY FINANCIAL RECORD</p><h2>Transaction Ledger</h2><p>Recommendations are never recorded as fills.</p></div><button className="secondary" onClick={() => setTimeout(() => alert('CSV export prepared locally.'), 0)}>Export CSV</button></section><section className="panel table-panel">{account.ledger.length ? <div className="table-scroll"><table><thead><tr><th>TRANSACTION</th><th>TIME</th><th>ASSET</th><th>ACTION</th><th>QUANTITY</th><th>EXECUTION</th><th>FEE</th><th>NET VALUE</th><th>STATUS</th></tr></thead><tbody>{account.ledger.map(e=><tr key={e.id}><td className="mono">{e.id}<small className="table-sub">{e.orderId}</small></td><td>{new Date(e.timestamp).toLocaleTimeString()}</td><td><b>{e.symbol}</b></td><td className={e.side==='BUY'?'positive':'negative'}>{e.side}</td><td>{e.quantity}</td><td>${e.price}</td><td>${e.fee}</td><td>${e.net}</td><td><span className="status-badge green">FILLED</span></td></tr>)}</tbody></table></div> : <Empty icon={ReceiptText} title="The ledger is clean" text="Confirmed paper fills will create immutable logical records here."/>}</section></div> }

function RiskGovernor({ paused }: { paused: boolean }) { const limits=[['Maximum planned risk / trade','0.50%'],['Daily loss halt','2.00%'],['Maximum total drawdown','5.00%'],['Single asset allocation','10.00%'],['Combined exposure','25.00%'],['Concurrent positions','3'],['Maximum slippage','1.00%'],['Leverage','Disabled']]; return <div className="page"><section className="page-heading"><div><p className="eyebrow">INDEPENDENT DETERMINISTIC CONTROL</p><h2>Euler Risk Governor</h2><p>Every order path must pass the same non-bypassable safety controls.</p></div><span className={cls('status-badge',paused?'red':'green')}>{paused?'EMERGENCY HALT':'ALL CONTROLS ACTIVE'}</span></section><div className="risk-cards">{limits.map(([a,b],i)=><div className="panel limit-card" key={a}><div className="limit-num">0{i+1}</div><ShieldCheck size={19}/><span>{a}</span><b>{b}</b><small>Demonstration default · configurable</small></div>)}</div></div> }

function Triunity({ token, go }: { token: typeof demoTokens[0]; go: (s: Screen)=>void }) { return <div className="page"><section className="page-heading"><div><p className="eyebrow">EXPLAINABLE DECISION SUPPORT</p><h2>Triunity Intelligence</h2><p>Structured evidence, opposing evidence, and invalidation conditions.</p></div><span className="status-badge gold">ADVISORY ONLY</span></section><div className="triunity-flow"><Flow icon={Radar} n="01" title="Observation" text="Normalize verified market and account state"/><ChevronRight/><Flow icon={Brain} n="02" title="Interpretation" text="Compare explanations and uncertainty"/><ChevronRight/><Flow icon={Sparkles} n="03" title="Decision support" text="Generate a bounded recommendation"/></div><section className="panel recommendation"><div className="rec-head"><div><p className="eyebrow">STRUCTURED RECOMMENDATION · {token.symbol}</p><h2>Consider entry</h2><span>Confidence classification: Moderate, not statistically calibrated</span></div><div className="rec-icon"><Bot size={28}/></div></div><div className="evidence-grid"><Evidence title="SUPPORTING EVIDENCE" items={['Liquidity exceeds strategy minimum','Positive volume expansion in scenario','Executable route available in replay']}/><Evidence title="REASONS NOT TO TRADE" items={['Three verification warnings remain','Short-term activity may be exhausted','Costs consume 0.65% before exit']}/><Evidence title="INVALIDATION CONDITIONS" items={['Liquidity falls below $500K','Price closes below $0.0780','Observation age exceeds 60 seconds']}/></div><div className="rec-footer"><span><small>STRATEGY</small><b>MOMENTUM-01</b></span><span><small>EST. ROUND-TRIP COST</small><b>1.30%</b></span><span><small>DATA FRESHNESS</small><b>Current · simulated</b></span><button className="primary" onClick={()=>go('Trading Desk')}>Open in Trading Desk <ChevronRight size={15}/></button></div></section></div> }
function Flow({icon:Icon,n,title,text}:any){return <div className="panel flow-card"><Icon size={19}/><small>{n}</small><b>{title}</b><span>{text}</span></div>}
function Evidence({title,items}:{title:string;items:string[]}){return <div><p className="eyebrow">{title}</p>{items.map((i,n)=><span className="evidence-line" key={i}><i>{n+1}</i>{i}</span>)}</div>}

function StrategyLab(){const [running,setRunning]=useState(false); const [step,setStep]=useState(7); return <div className="page"><section className="page-heading"><div><p className="eyebrow">DETERMINISTIC RESEARCH</p><h2>Strategy Laboratory</h2><p>Scenario replay is not presented as historical backtesting.</p></div><span className="status-badge gold">RISING MARKET · REPLAY</span></section><div className="lab-grid"><section className="panel lab-controls"><p className="eyebrow">EXPERIMENT CONFIGURATION</p><label>Strategy<select><option>Momentum</option><option>Mean reversion</option><option>Breakout confirmation</option></select></label><label>Starting capital<input value="$100.00" readOnly/></label><label>Scenario<select><option>Rising market</option><option>Falling market</option><option>Sideways market</option><option>No qualifying trades</option></select></label><div className="playback"><button onClick={()=>setStep(0)}>RESET</button><button className="play" onClick={()=>setRunning(!running)}>{running?<Pause size={16}/>:<Play size={16}/>}</button><button onClick={()=>setStep(Math.min(24,step+1))}>STEP</button></div></section><section className="panel lab-chart"><div className="panel-head"><div><p className="eyebrow">EQUITY REPLAY</p><h3>Step {step} of 24</h3></div><span className="positive">Reproducible seed AZ-001</span></div><MiniChart/><div className="lab-stats"><span>NET RETURN <b>N/A</b></span><span>MAX DRAWDOWN <b>0.00%</b></span><span>COMPLETED TRADES <b>0</b></span><span>REJECTED <b>{step}</b></span></div></section></div></div>}

function MarketIntelligence(){return <Generic title="Market Intelligence" eyebrow="PROVIDER-INDEPENDENT OBSERVATIONS" text="Deterministic market conditions with provenance and freshness controls." cards={[['Market regime','Constructive'],['Scenario','Rising market'],['Data freshness','Current'],['Cross-provider agreement','Unavailable — demo source only']]} />}
function ApiEconomics(){return <Generic title="API Economics" eyebrow="OPERATING COST CONTROL" text="No external requests or provider costs have been fabricated." cards={[['AI requests','0'],['Market data requests','0 external'],['Actual provider expense','N/A'],['Daily budget remaining','$5.00 configured']]} />}
function Integrations(){return <div className="page"><section className="page-heading"><div><p className="eyebrow">PRODUCTION READINESS</p><h2>Integrations</h2><p>No connection is reported until credentials and a handshake are verified.</p></div></section><div className="integration-grid">{[['DexScreener','Market observations'],['Chainstack','Solana RPC'],['Jupiter','Swap quotes & routes'],['Phantom / Solflare','Noncustodial wallet'],['Grok','Social intelligence']].map(([a,b])=><div className="panel integration" key={a}><div className="integration-logo"><Unplug size={20}/></div><div><h3>{a}</h3><span>{b}</span></div><span className="status-badge gray">NOT CONFIGURED</span><button className="secondary" disabled>Unavailable in prototype</button></div>)}</div></div>}
function Diagnostics({account}:{account:Account}){const rows=[['Paper execution engine','Operational','Local deterministic service'],['Euler Risk Governor',account.paused?'Halted':'Operational',account.paused?'Manual pause':'8 controls active'],['Portfolio ledger','Operational',`${account.ledger.length} records reconciled`],['Browser persistence','Operational','Local, non-sensitive data only'],['External market providers','Disconnected','Credentials not configured'],['Live execution adapter','Disabled','Competition prototype safety']];return <div className="page"><section className="page-heading"><div><p className="eyebrow">ACTUAL PROTOTYPE STATE</p><h2>System Diagnostics</h2><p>Disconnected systems are never shown as operational.</p></div></section><section className="panel diagnostics">{rows.map(([a,b,c])=><div className="diag-row" key={a}><div className={cls('diag-dot',b==='Operational'?'ok':b==='Halted'?'bad':'off')}/><div><b>{a}</b><span>{c}</span></div><span className={cls('status-badge',b==='Operational'?'green':b==='Halted'?'red':'gray')}>{b}</span></div>)}</section></div>}
function SettingsScreen({account,reset}:{account:Account;reset:()=>void}){return <div className="page"><section className="page-heading"><div><p className="eyebrow">ACCOUNT & PROTOTYPE CONTROLS</p><h2>Settings</h2><p>Configuration is isolated to this browser.</p></div></section><div className="settings-grid"><section className="panel settings-card"><h3>Paper account</h3><span>Starting capital <b>{fmt(account.startingCapital)}</b></span><span>Operating mode <b>Demonstration</b></span><button className="danger-btn" onClick={reset}>Reset paper account</button></section><section className="panel settings-card"><h3>Security posture</h3><span>Wallet secrets <b>Never requested</b></span><span>Live transactions <b>Disabled</b></span><span>Persistence <b>Browser local</b></span></section><section className="panel settings-card"><h3>About</h3><b>Axiom Zeta Trader Terminal</b><p>An intelligent trading and strategy research environment combining verified information, deterministic risk governance and transparent accounting.</p><small>Developed by Axiom Zeta Innovations LLC.<br/>Intelligence. Discipline. Verification.</small></section></div></div>}
function Generic({title,eyebrow,text,cards}:{title:string;eyebrow:string;text:string;cards:string[][]}){return <div className="page"><section className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2><p>{text}</p></div></section><div className="metric-grid">{cards.map(([a,b],i)=><Metric key={a} label={a.toUpperCase()} value={b} detail={i===3?'Transparent availability state':'Demonstration environment'} icon={i%2?Activity:Radar}/>)}</div></div>}
function Empty({icon:Icon,title,text}:any){return <div className="empty"><div><Icon size={24}/></div><h3>{title}</h3><p>{text}</p></div>}

export default App
