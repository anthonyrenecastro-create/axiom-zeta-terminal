import Link from 'next/link'
import AlertsCenter from '@/components/terminal/AlertsCenter'

export default function AlertsPage() {
  return <main className="min-h-screen bg-[#09090f] px-4 py-6 text-zinc-100 sm:px-8 lg:px-12">
    <div className="mx-auto max-w-7xl"><div className="mb-8 flex items-center justify-between border-b border-zinc-700 pb-5"><span className="font-semibold tracking-[.16em] text-violet-200">AXIOM ZETA</span><Link href="/" className="inline-flex min-h-11 items-center rounded border border-zinc-600 px-4 text-sm focus-visible:outline-2 focus-visible:outline-violet-400">Back to terminal</Link></div><AlertsCenter/></div>
  </main>
}
