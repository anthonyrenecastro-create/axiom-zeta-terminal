'use client'

import { useEffect, useRef, useState } from 'react'
import { decodePublicKey, ownershipMessage, verifyOwnership } from './walletProof'

interface WalletProvider {
  publicKey?: { toString(): string }
  connect(): Promise<{ publicKey: { toString(): string } }>
  disconnect(): Promise<void>
  signMessage?(message: Uint8Array, encoding?: string): Promise<{ signature: Uint8Array } | Uint8Array>
  on?(event: string, handler: () => void): void
  removeListener?(event: string, handler: () => void): void
}
type WalletWindow = Window & { phantom?: { solana?: WalletProvider }; solflare?: WalletProvider }

export default function WalletAuthorization() {
  const [provider, setProvider] = useState<WalletProvider | null>(null)
  const [address, setAddress] = useState('')
  const [expires, setExpires] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [gate, setGate] = useState('')
  const generation = useRef(0)
  const locked = useRef(false)
  const valid = expires > now

  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  useEffect(() => {
    if (!provider) return
    const invalidate = () => {
      generation.current++
      setExpires(0); setAddress(''); setProvider(null); setMessage(''); setAcknowledged(false)
    }
    provider.on?.('accountChanged', invalidate)
    provider.on?.('disconnect', invalidate)
    return () => { provider.removeListener?.('accountChanged', invalidate); provider.removeListener?.('disconnect', invalidate) }
  }, [provider])
  useEffect(() => () => { generation.current++ }, [])

  async function connect(name: 'Phantom' | 'Solflare') {
    if (locked.current) return
    locked.current = true; setBusy(true); setError('')
    const version = ++generation.current
    try {
      const w = window as WalletWindow
      const wallet = name === 'Phantom' ? w.phantom?.solana : w.solflare
      if (!wallet) throw new Error(`${name} is not available. Install its browser extension and open the published app in a supported browser. Embedded previews may not expose extensions.`)
      const result = await wallet.connect()
      if (version !== generation.current) return
      const key = result.publicKey.toString()
      decodePublicKey(key)
      setProvider(wallet); setAddress(key); setExpires(0); setMessage(''); setAcknowledged(false)
    } catch (err) { setError(err instanceof Error ? err.message : 'Wallet connection was declined or failed.') }
    finally { locked.current = false; setBusy(false) }
  }

  function prepare() {
    setExpires(0); setAcknowledged(false); setError('')
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('')
    setMessage(ownershipMessage(window.location.origin, address, nonce, Date.now()))
  }

  async function sign() {
    if (locked.current || !provider || !message || !acknowledged) return
    locked.current = true; setBusy(true); setError(''); setExpires(0)
    const version = generation.current
    const originalAddress = address
    try {
      if (!provider.signMessage) throw new Error('This wallet does not support message signing.')
      const expiryLine = message.split('\n').find(line => line.startsWith('Expires: '))!
      const deadline = Date.parse(expiryLine.slice(9))
      if (Date.now() >= deadline) throw new Error('Challenge expired. Prepare a new proof.')
      const bytes = new TextEncoder().encode(message)
      const result = await provider.signMessage(bytes, 'utf8')
      const signature = new Uint8Array(result instanceof Uint8Array ? result : result.signature)
      const verified = await verifyOwnership(originalAddress, bytes, signature)
      if (generation.current !== version) return
      if (provider.publicKey?.toString() !== originalAddress || !verified || Date.now() >= deadline) throw new Error('Signature verification failed, the challenge expired, or the wallet account changed.')
      setExpires(deadline); setNow(Date.now()); setMessage(''); setAcknowledged(false)
    } catch (err) { if (generation.current === version) setError(err instanceof Error ? err.message : 'Wallet signature was declined or unsupported.') }
    finally { locked.current = false; setBusy(false) }
  }

  async function disconnect() {
    const current = provider
    generation.current++
    setProvider(null); setAddress(''); setExpires(0); setMessage(''); setAcknowledged(false); setError('')
    try { await current?.disconnect() } catch { setError('Local proof revoked. Disconnect the site in your wallet to revoke its connection as well.') }
  }

  const button = 'min-h-11 rounded border border-zinc-600 px-4 py-2 text-sm font-semibold text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-400 disabled:opacity-50'
  return <section className="space-y-5 rounded-lg border border-zinc-700 bg-[#14111d] p-5 text-sm text-zinc-200">
    <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-xl font-semibold">Wallet authorization</h2><p className="mt-2 text-zinc-300">Noncustodial connection and locally verified ownership. No spending permissions.</p></div><span className="self-start rounded border border-violet-700 px-3 py-2 text-violet-200">{valid ? 'Local proof verified' : address ? 'Connected · not verified' : 'Disconnected'}</span></div>
    {!address ? <div className="flex flex-wrap gap-3">{(['Phantom','Solflare'] as const).map(name => <button key={name} disabled={busy} className={button} onClick={() => connect(name)}>Connect {name}</button>)}</div> :
      <div className="space-y-4"><p className="break-all font-mono">Public address: {address}</p><div className="flex flex-wrap gap-3"><button disabled={busy} className={button} onClick={prepare}>{valid ? 'Renew ownership proof' : 'Prepare ownership proof'}</button><button className={button} onClick={disconnect}>Disconnect & revoke local proof</button></div></div>}
    {valid && <p className="text-emerald-200">Signature checked using Ed25519. Local proof expires in {Math.max(0, Math.ceil((expires-now)/1000))}s. It is not a server-authenticated session.</p>}
    {message && <div className="space-y-3"><h3 className="font-semibold">Review the exact message before signing</h3><pre className="whitespace-pre-wrap break-all rounded border border-zinc-600 bg-zinc-950 p-4 text-sm">{message}</pre><label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} className="size-5 accent-violet-500 focus-visible:outline-2 focus-visible:outline-violet-400"/>I understand this proves local ownership only.</label><button disabled={busy || !acknowledged} onClick={sign} className={button}>{busy ? 'Awaiting wallet…' : 'Sign ownership message'}</button></div>}
    <div aria-live="polite">{error && <p role="alert" className="break-words text-red-200">{error}</p>}</div>
    <div className="space-y-3 rounded border border-amber-700 bg-amber-950/20 p-4 text-amber-100"><h3 className="font-semibold">Live execution: blocked by server policy</h3><p>Wallet connection never enables trading. Server wallet sessions, verified quotes, on-chain safety checks, atomic orders and chain confirmation are not implemented. No transaction-signing or broadcasting method is called.</p><button className={button} onClick={async () => { setGate('Checking server policy…'); try { const res = await fetch('/integrations/execution', { method:'POST', headers:{'Content-Type':'application/json'}, body:'{}' }); const data = await res.json(); setGate(data.error || 'Execution remains blocked.') } catch { setGate('Policy service unavailable. Execution remains blocked.') } }}>Check execution gate</button><p role="status">{gate}</p></div>
    <p className="text-zinc-300">No private keys, seed phrases, signatures, or wallet sessions are stored. Account changes and disconnects revoke local proof. Message-signing support depends on your wallet and browser.</p>
  </section>
}
