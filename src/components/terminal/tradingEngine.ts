export type Side = 'BUY' | 'SELL'

export interface Position {
  symbol: string
  quantity: number
  averagePrice: number
  currentPrice: number
}

export interface LedgerEntry {
  id: string
  orderId: string
  timestamp: string
  symbol: string
  side: Side
  quantity: number
  price: number
  gross: number
  fee: number
  net: number
  strategy: string
  status: 'Filled'
  riskDecision: 'Approved'
}

export interface Account {
  startingCapital: number
  cash: number
  positions: Position[]
  ledger: LedgerEntry[]
  realizedPnl: number
  fees: number
  paused: boolean
}

export interface OrderDraft {
  side: Side
  symbol: string
  amount: number
  price: number
  maxSlippage: number
}

export interface RiskResult {
  approved: boolean
  reason: string
  plannedRisk: number
}

const round = (value: number, places = 6) =>
  Math.round((value + Number.EPSILON) * 10 ** places) / 10 ** places

export const createAccount = (capital: number): Account => ({
  startingCapital: capital,
  cash: capital,
  positions: [],
  ledger: [],
  realizedPnl: 0,
  fees: 0,
  paused: false,
})

export const accountEquity = (account: Account) =>
  round(account.cash + account.positions.reduce((sum, p) => sum + p.quantity * p.currentPrice, 0), 2)

export function evaluateRisk(account: Account, order: OrderDraft): RiskResult {
  const reject = (reason: string): RiskResult => ({ approved: false, reason, plannedRisk: 0 })
  if (!['BUY', 'SELL'].includes(order.side)) return reject('Unsupported order direction.')
  if (!Number.isFinite(order.price) || order.price <= 0) return reject('A valid positive market price is required.')
  if (!Number.isFinite(order.maxSlippage) || order.maxSlippage < 0) return reject('Slippage must be finite and nonnegative.')
  if (!Number.isFinite(account.cash) || account.cash < 0 || !Number.isFinite(accountEquity(account)) || accountEquity(account) <= 0)
    return reject('Account state is invalid; reconciliation is required.')
  if (account.paused) return { approved: false, reason: 'Manual emergency pause is active.', plannedRisk: 0 }
  if (!Number.isFinite(order.amount) || order.amount <= 0)
    return { approved: false, reason: 'Enter a valid order value.', plannedRisk: 0 }
  if (order.maxSlippage > 0.01)
    return { approved: false, reason: 'Estimated slippage exceeds the 1.00% limit.', plannedRisk: 0 }
  const existingValue = account.positions.find(p => p.symbol === order.symbol)
  const equity = accountEquity(account)
  const exposure = account.positions.reduce((sum, p) => sum + p.quantity * p.currentPrice, 0)
  const buyCost = order.amount * (1 + order.maxSlippage) * 1.0025
  if (order.side === 'BUY' && order.amount + (existingValue ? existingValue.quantity * existingValue.currentPrice : 0) > equity * 0.1)
    return { approved: false, reason: 'Order exceeds the 10% single-asset allocation limit.', plannedRisk: order.amount * 0.05 }
  if (order.side === 'BUY' && exposure + order.amount > equity * 0.25)
    return reject('Order exceeds the 25% combined exposure limit.')
  if (order.side === 'BUY' && equity <= account.startingCapital * 0.98)
    return reject('Conservative loss halt: equity is down at least 2% from starting capital. Daily baselines are not yet tracked.')
  if (order.side === 'BUY' && buyCost > account.cash)
    return { approved: false, reason: 'Insufficient available cash after estimated costs.', plannedRisk: 0 }
  if (order.side === 'BUY' && account.positions.length >= 3 && !account.positions.some((p) => p.symbol === order.symbol))
    return { approved: false, reason: 'Maximum of 3 concurrent positions reached.', plannedRisk: 0 }
  const position = account.positions.find((p) => p.symbol === order.symbol)
  if (Math.round(order.amount / order.price * 1e6) <= 0) return reject('Order quantity is below supported precision.')
  if (order.side === 'SELL' && (!position || order.amount / order.price > position.quantity + 1e-9))
    return { approved: false, reason: 'Sell quantity exceeds available holdings.', plannedRisk: 0 }
  return { approved: true, reason: 'Order satisfies all active deterministic risk limits.', plannedRisk: round(order.amount * 0.005, 2) }
}

export function executePaperOrder(account: Account, order: OrderDraft): Account {
  const risk = evaluateRisk(account, order)
  if (!risk.approved) return account
  const slippage = order.side === 'BUY' ? 1 + order.maxSlippage : 1 - order.maxSlippage
  const fillPrice = round(order.price * slippage, 6)
  const quantity = round(order.amount / order.price, 6)
  const gross = round(quantity * fillPrice, 6)
  const fee = round(gross * 0.0025, 6)
  const id = `TX-${String(account.ledger.length + 1).padStart(4, '0')}`
  const entry: LedgerEntry = {
    id,
    orderId: `AZ-${Date.now().toString(36).toUpperCase()}`,
    timestamp: new Date().toISOString(),
    symbol: order.symbol,
    side: order.side,
    quantity,
    price: fillPrice,
    gross,
    fee,
    net: round(order.side === 'BUY' ? gross + fee : gross - fee, 6),
    strategy: 'MOMENTUM-01',
    status: 'Filled',
    riskDecision: 'Approved',
  }

  const positions = account.positions.map((p) => ({ ...p }))
  const index = positions.findIndex((p) => p.symbol === order.symbol)
  let cash = account.cash
  let realizedPnl = account.realizedPnl
  if (order.side === 'BUY') {
    cash = round(cash - gross - fee, 6)
    if (index >= 0) {
      const p = positions[index]
      const total = p.quantity + quantity
      p.averagePrice = round((p.quantity * p.averagePrice + gross) / total, 6)
      p.quantity = total
    } else {
      positions.push({ symbol: order.symbol, quantity, averagePrice: fillPrice, currentPrice: order.price })
    }
  } else if (index >= 0) {
    const p = positions[index]
    cash = round(cash + gross - fee, 6)
    realizedPnl = round(realizedPnl + quantity * (fillPrice - p.averagePrice) - fee, 6)
    p.quantity = round(p.quantity - quantity, 6)
    if (p.quantity <= 0.000001) positions.splice(index, 1)
  }

  return {
    ...account,
    cash,
    positions,
    realizedPnl,
    fees: round(account.fees + fee, 6),
    ledger: [entry, ...account.ledger],
  }
}
