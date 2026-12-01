'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, CheckCircle2, ChevronRight, ExternalLink, Mail, Monitor, Radar, ShieldCheck, Smartphone } from 'lucide-react'
import type { MonitorRule, NotificationDelivery, OpportunityAlert } from '@/payload-types'

type AccountView = { email: string; emailEnabled: boolean; telegramEnabled: boolean; telegramLinked: boolean }
type Dashboard = {
  user: AccountView; rules: MonitorRule[]; alerts: OpportunityAlert[]; deliveries: NotificationDelivery[]; devices: number
  configuration: { email: boolean; telegram: boolean; push: boolean; publicPushKey: string | null; schedulerSecretConfigured: boolean; lastSchedulerTick: string | null }
}
const panel = 'rounded-xl border border-zinc-700/80 bg-[#121019] p-5 sm:p-6'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-zinc-600 px-4 py-2 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 disabled:cursor-not-allowed disabled:opacity-50'
const input = 'min-h-11 w-full rounded-md border border-zinc-600 bg-[#09090f] px-3 py-2 text-sm text-zinc-100 outline-none focus-visible:outline-2 focus-visible:outline-violet-400'
const defaults = { mint:'', targetPrice:'', stopPrice:'', roundTripCostPct:'1.5', minNetTargetPct:'3', minLiquidity:'500000', minVolume24h:'100000', minMomentum5m:'1' }

async function request(path: string, body?: unknown) {
  const response = await fetch(path, body ? { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) } : { cache:'no-store' })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Service request failed.')
  return result
}

export default function AlertsCenter() {
  const [account, setAccount] = useState<AccountView | null>(null)
  const [data, setData] = useState<Dashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [register, setRegister] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [rule, setRule] = useState(defaults)
  const [polling, setPolling] = useState(false)
  const [telegramURL, setTelegramURL] = useState('')
  const [deviceEnabled, setDeviceEnabled] = useState(false)
  const lock = useRef(false)
  const verifiedOnce = useRef(false)

  const refresh = useCallback(async () => {
    const status = await request('/account')
    setAccount(status.user)
    if (status.user) setData(await request('/monitoring'))
    else { setData(null); setPolling(false) }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const token = new URL(window.location.href).searchParams.get('verify')
        if (token && !verifiedOnce.current) {
          verifiedOnce.current = true
          const res = await request('/account', { action:'verify', token })
          setNotice(res.message)
          window.history.replaceState(null, '', '/alerts')
        }
        await refresh()
        if ('serviceWorker' in navigator) {
          const registration = await navigator.serviceWorker.getRegistration('/')
          const subscription = await registration?.pushManager.getSubscription()
          if (active) setDeviceEnabled(!!subscription)
        }
      } catch (err) { if (active) setError(err instanceof Error ? err.message : 'Account service unavailable.') }
      finally { if (active) setLoading(false) }
    })()
    return () => { active = false }
  }, [refresh])

  async function perform(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(''); setNotice('')
    try { await action() } catch (err) { setError(err instanceof Error ? err.message : 'Action failed.') }
    finally { lock.current = false; setBusy(false) }
  }

  useEffect(() => {
    if (!polling || !account) return
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && !lock.current) void perform(async () => {
        await request('/monitoring',{ action:'check' })
        await refresh()
      })
    }, 65000)
    return () => clearInterval(timer)
  }, [polling, account, refresh])

  async function push(enable: boolean) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
      throw new Error('Web push is unavailable here. On iPhone/iPad, add the published app to your Home Screen, open it there, and retry.')
    const registration = await navigator.serviceWorker.register('/axiom-sw.js', { scope:'/' })
    await navigator.serviceWorker.ready
    if (!enable) {
      const subscription = await registration.pushManager.getSubscription()
      if (subscription) { await request('/monitoring',{ action:'unsubscribePush', endpoint:subscription.endpoint }); await subscription.unsubscribe() }
      setDeviceEnabled(false)
    } else {
      const key = data?.configuration.publicPushKey
      if (!key || !data?.configuration.push) throw new Error('Web push keys are not configured.')
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') throw new Error('Notification permission was not granted. Change it in browser settings to retry.')
      const raw = atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'='))
      const applicationServerKey = new Uint8Array(Array.from(raw,c=>c.charCodeAt(0)))
      const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey })
      try { await request('/monitoring',{ action:'subscribePush', subscription:subscription.toJSON() }) }
      catch (err) { await subscription.unsubscribe(); throw err }
      setDeviceEnabled(true)
    }
    await refresh()
  }

  const schedulerRecent = data?.configuration.lastSchedulerTick && Date.now() - Date.parse(data.configuration.lastSchedulerTick) < 180000
  return <div className="space-y-5 text-sm text-zinc-100">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-[.18em] text-violet-300">Evidence, wherever you are</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Opportunity alerts</h1><p className="mt-3 max-w-2xl leading-relaxed text-zinc-300">Monitor live Solana observations on desktop and phone. Get notified when your research thresholds are met—not when a profit is guaranteed.</p></div><span className="flex items-center gap-2 rounded-full border border-amber-700/80 bg-amber-950/30 px-3 py-2 text-sm text-amber-200"><ShieldCheck size={16}/>No automatic trading</span></div>
    {(error || notice) && <div aria-live="polite" role={error?'alert':'status'} className={`${panel} ${error?'text-red-200':'text-emerald-200'}`}>{error || notice}</div>}
    {loading ? <div className={panel}>Checking your account…</div> : !account ?
      <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <section className={panel}><div className="mb-6 flex size-12 items-center justify-center rounded-xl border border-violet-700 bg-violet-950/40 text-violet-300"><Bell size={23}/></div><h2 className="text-xl font-semibold">{register?'Create your alert account':'Sign in to your watchtower'}</h2><p className="mt-2 text-zinc-300">Your monitoring rules and alert history stay private and sync across devices.</p>
          <form className="mt-6 space-y-4" onSubmit={e=>{e.preventDefault();void perform(async()=>{const result=await request('/account',{action:register?'register':'login',email,password});setPassword('');setNotice(result.message||'Signed in.');await refresh()})}}>
            <label className="block space-y-2"><span>Email address</span><input className={input} type="email" value={email} autoComplete="email" required maxLength={254} onChange={e=>setEmail(e.target.value)}/></label>
            <label className="block space-y-2"><span>Password · 12–128 characters</span><input className={input} type="password" value={password} autoComplete={register?'new-password':'current-password'} required minLength={12} maxLength={128} onChange={e=>setPassword(e.target.value)}/></label>
            <button disabled={busy} className={`${button} w-full border-violet-500 bg-violet-600 hover:bg-violet-500`}>{busy?'Please wait…':register?'Create account & verify email':'Sign in'}<ChevronRight size={16}/></button>
          </form><button className={`${button} mt-3 w-full`} disabled={busy} onClick={()=>{setRegister(!register);setError('')}}>{register?'Already registered? Sign in':'New here? Create an account'}</button>
          <p className="mt-4 text-sm leading-relaxed text-zinc-300">When external email delivery is configured, registration sends a verification link; otherwise your account is verified locally for immediate testing. This is separate from Payload Admin and your wallet.</p>
        </section>
        <section className={`${panel} space-y-6`}><h2 className="text-xl font-semibold">Three channels. One audit trail.</h2>{[
          [Monitor,'In-app','Inspect the live screen and optionally check once a minute while it is visible.'],
          [Smartphone,'Web push','Opt in on each device. iPhone requires a Home Screen installation. OS delivery can be delayed.'],
          [Mail,'Telegram + email','Link your private Telegram chat and opt in to emails. Delivery attempts are tracked separately.'],
        ].map(([Icon,title,copy])=>{const I=Icon as typeof Monitor;return <div key={String(title)} className="flex gap-4"><I className="mt-1 shrink-0 text-violet-300" size={21}/><div><h3 className="font-semibold">{String(title)}</h3><p className="mt-2 leading-relaxed text-zinc-300">{String(copy)}</p></div></div>})}
          <div className="rounded-lg border border-zinc-600 p-4 leading-relaxed text-zinc-300">Closed-app monitoring runs on the server, not your phone. It requires an external scheduler calling the authenticated monitor endpoint. No scheduler is provisioned automatically.</div>
        </section>
      </div> : data && <>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-700 bg-[#15121d] px-4 py-3"><span className="break-all">Signed in as <b>{account.email}</b></span><div className="flex gap-2"><button className={button} disabled={busy} onClick={()=>void perform(refresh)}>Refresh</button><button className={button} disabled={busy} onClick={()=>void perform(async()=>{await request('/account',{action:'logout'});await refresh()})}>Sign out</button></div></div>
        <div className="grid gap-4 lg:grid-cols-3">
          <section className={panel}><p className="text-zinc-300">Open-app monitoring</p><h2 className="mt-2 text-xl font-semibold">{polling?'Checking while visible':'Manual checks'}</h2><p className="my-4 leading-relaxed text-zinc-300">Five saved rules maximum. Visible-page checks every 65 seconds; skipped while hidden.</p><button className={button} disabled={busy} onClick={()=>setPolling(!polling)}>{polling?'Stop visible-page checks':'Start visible-page checks'}</button></section>
          <section className={panel}><p className="text-zinc-300">Closed-app monitor</p><h2 className={`mt-2 text-xl font-semibold ${schedulerRecent?'text-emerald-200':'text-amber-200'}`}>{schedulerRecent?'Recent scheduler trigger':'Scheduler not confirmed'}</h2><p className="mt-4 leading-relaxed text-zinc-300">Last trigger: {data.configuration.lastSchedulerTick?new Date(data.configuration.lastSchedulerTick).toLocaleString():'Never'}. A trigger does not guarantee successful evaluations or delivery.</p></section>
          <section className={panel}><p className="text-zinc-300">Evidence inbox</p><h2 className="mt-2 text-xl font-semibold">{data.alerts.length} recent alerts</h2><p className="my-4 leading-relaxed text-zinc-300">At most one research alert per rule every 15 minutes. Missing data never becomes a positive signal.</p><button className={button} disabled={busy || !data.rules.length} onClick={()=>void perform(async()=>{await request('/monitoring',{action:'check'});await refresh();setNotice('Evaluation requested. Inspect each rule decision and the alert inbox.')})}>Check rules now</button></section>
        </div>
        <div className="grid gap-4 xl:grid-cols-3">
          <Channel title="Web push" icon={Smartphone} configured={data.configuration.push} description={`${data.devices} subscribed devices. Enable separately on each phone or desktop.`}>
            <button className={button} disabled={busy || (!deviceEnabled&&!data.configuration.push)} onClick={()=>void perform(()=>push(!deviceEnabled))}>{deviceEnabled?'Disable on this device':'Enable on this device'}</button>
          </Channel>
          <Channel title="Telegram" icon={Bell} configured={data.configuration.telegram} description={data.user.telegramLinked?'Private chat linked. You can pause Telegram alerts below.':'Prove chat ownership using a short-lived bot link. No manual chat ID required.'}>
            {!data.user.telegramLinked ? <><button className={button} disabled={busy||!data.configuration.telegram} onClick={()=>void perform(async()=>{const result=await request('/monitoring',{action:'telegramStart'});setTelegramURL(result.telegramURL)})}>Create Telegram link</button>{telegramURL&&<><a className={button} href={telegramURL} target="_blank" rel="noreferrer">Open bot & press Start <ExternalLink size={15}/></a><button className={button} disabled={busy} onClick={()=>void perform(async()=>{await request('/monitoring',{action:'telegramVerify'});setTelegramURL('');await refresh()})}>Verify Telegram link</button></>}</> : <button className={button} disabled={busy} onClick={()=>void perform(async()=>{await request('/monitoring',{action:'preferences',emailEnabled:data.user.emailEnabled,telegramEnabled:!data.user.telegramEnabled});await refresh()})}>{data.user.telegramEnabled?'Pause Telegram':'Enable Telegram'}</button>}
          </Channel>
          <Channel title="Email" icon={Mail} configured={data.configuration.email} description={`Verified account email: ${account.email}. Provider acceptance is not inbox confirmation.`}>
            <button className={button} disabled={busy||!data.configuration.email} onClick={()=>void perform(async()=>{await request('/monitoring',{action:'preferences',emailEnabled:!data.user.emailEnabled,telegramEnabled:data.user.telegramEnabled});await refresh()})}>{data.user.emailEnabled?'Pause email alerts':'Opt in to email alerts'}</button>
          </Channel>
        </div>
        <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
          <section className={panel}><h2 className="flex items-center gap-2 text-xl font-semibold"><Radar size={20} className="text-violet-300"/>Create a research rule</h2><p className="mt-3 leading-relaxed text-zinc-300">Targets and costs are your assumptions, not a model forecast. The monitor also requires observed five-minute momentum, liquidity and volume thresholds.</p><form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void perform(async()=>{await request('/monitoring',{ action:'addRule',...Object.fromEntries(Object.entries(rule).map(([k,v])=>[k,k==='mint'?v:Number(v)])) });setRule(defaults);await refresh();setNotice('Monitoring rule saved. No trade has been authorized.')})}}>
            <label className="space-y-2 sm:col-span-2"><span>Exact Solana mint address</span><input className={`${input} font-mono`} value={rule.mint} required pattern="[1-9A-HJ-NP-Za-km-z]{32,44}" onChange={e=>setRule({...rule,mint:e.target.value})}/></label>
            {([['targetPrice','Target price · USD'],['stopPrice','Planned stop · USD'],['roundTripCostPct','Round-trip costs · %'],['minNetTargetPct','Min. target after costs · %'],['minLiquidity','Min. liquidity · USD'],['minVolume24h','Min. 24h volume · USD'],['minMomentum5m','Min. 5m momentum · %']] as const).map(([key,label])=><label className="space-y-2" key={key}><span>{label}</span><input className={input} type="number" step="any" min={key==='minVolume24h'||key==='minMomentum5m'?0:key==='minLiquidity'?50000:.000000001} value={rule[key]} required onChange={e=>setRule({...rule,[key]:e.target.value})}/></label>)}
            <button className={`${button} sm:col-span-2 bg-violet-600`} disabled={busy||data.rules.length>=5}>Save private monitoring rule</button>
          </form></section>
          <section className={`${panel} space-y-4`}><h2 className="text-xl font-semibold">Your monitored assets</h2>{!data.rules.length?<p className="rounded-lg border border-dashed border-zinc-600 p-6 leading-relaxed text-zinc-300">No assets are monitored yet. Save an exact-mint rule to begin. No demo token is enrolled automatically.</p>:data.rules.map(r=><div key={r.id} className="space-y-3 rounded-lg border border-zinc-700 bg-zinc-950/50 p-4"><div className="flex items-center justify-between gap-3"><span className="min-w-0 break-all font-mono text-sm">{r.mint}</span><button className={button} disabled={busy} onClick={()=>void perform(async()=>{await request('/monitoring',{action:'toggleRule',id:r.id,enabled:!r.enabled});await refresh()})}>{r.enabled?'Pause':'Resume'}</button></div><p className="text-zinc-300">Target ${r.targetPrice} · Stop ${r.stopPrice} · Assumed costs {r.roundTripCostPct}%</p><p className="leading-relaxed text-zinc-300">{r.lastDecision||'Not evaluated yet.'}</p><p className="text-zinc-300">Last checked: {r.lastCheckedAt?new Date(r.lastCheckedAt).toLocaleString():'Never'}</p></div>)}</section>
        </div>
        <section className={`${panel} space-y-4`}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Evidence inbox & delivery audit</h2><button className={button} disabled={busy||!data.rules.length} onClick={()=>void perform(async()=>{await request('/monitoring',{action:'test'});await refresh();setNotice('Delivery test processed. Check each channel’s status below.')})}>Send explicit delivery test</button></div>{!data.alerts.length?<p className="py-8 text-center text-zinc-300">No alerts yet. A valid session may produce zero candidates.</p>:data.alerts.map(a=><article key={a.id} className="space-y-3 rounded-lg border border-zinc-700 p-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold text-violet-200">{a.title}</h3><span className="text-zinc-300">{new Date(a.createdAt).toLocaleString()}</span></div><p className="leading-relaxed text-zinc-300">{a.body}</p><details><summary className="min-h-11 cursor-pointer py-3 text-violet-200 focus-visible:outline-2 focus-visible:outline-violet-400">Inspect source evidence</summary><pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded bg-zinc-950 p-3 text-sm">{JSON.stringify(a.evidence,null,2)}</pre></details><div className="space-y-2">{data.deliveries.filter(d=>(typeof d.alert==='string'?d.alert:d.alert.id)===a.id).map(d=><p className="break-words text-zinc-300" key={d.id}><b className={d.status==='accepted'?'text-emerald-200':'text-amber-200'}>{d.channel} · {d.status}</b> — {d.detail||'Attempt started; final status is unknown.'}</p>)}</div></article>)}</section>
      </>}
    <div className="rounded-lg border border-amber-700/80 bg-amber-950/20 p-4 leading-relaxed text-amber-100"><b>Risk boundary:</b> A target-scenario return is not expected return. Quotes, token safety, event freshness and probability of success are unverified. Stops are not guaranteed. Alerts do not enable live execution.</div>
    <section className={`${panel} leading-relaxed text-zinc-300`}><h2 className="mb-3 text-lg font-semibold text-zinc-100">Use on desktop and phone</h2><p>Open the same published HTTPS URL on both devices and sign in. On iPhone/iPad: Safari → Share → Add to Home Screen, then open the installed app and enable push. On supported desktop/Android browsers, use Install app or bookmark the site. There is no offline financial-data cache.</p><p className="mt-3">For closed-app scans, configure a trusted scheduler to POST to <code className="break-all">/monitoring/tick</code> every minute with the Bearer credential stored in MONITOR_CRON_SECRET. Do not put that secret in a URL or browser code. The endpoint checks up to ten oldest rules per tick. No trigger is reported until one has been observed.</p></section>
  </div>
}

function Channel({title,icon:Icon,configured,description,children}:{title:string;icon:typeof Bell;configured:boolean;description:string;children:React.ReactNode}) {
  return <section className={`${panel} flex flex-col gap-4`}><div className="flex items-center gap-3"><Icon size={21} className="text-violet-300"/><h2 className="text-lg font-semibold">{title}</h2></div><span className={`self-start rounded border px-2 py-1 text-sm ${configured?'border-violet-700 text-violet-200':'border-amber-700 text-amber-200'}`}>{configured?'Configured · test delivery required':'Not configured'}</span><p className="flex-1 leading-relaxed text-zinc-300">{description}</p><div className="flex flex-wrap gap-2">{children}</div></section>
}
