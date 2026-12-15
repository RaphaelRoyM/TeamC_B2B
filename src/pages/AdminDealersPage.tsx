import { useEffect, useMemo, useState } from 'react'
import { Check, Search, ShieldCheck, ShieldOff, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { btnGhost, btnPrimary, input } from '../styles/ui'

type Approval = 'pending' | 'approved' | 'rejected'
type View = 'pending' | 'approved' | 'rejected' | 'blocked' | 'all'
type Dealer = {
  id: string
  user_id: string
  shop_name: string
  gstin: string
  approval_status: Approval
  created_at: string
  profiles: { name: string; email: string; phone: string | null; status: 'active' | 'blocked' | 'pending' } | null
}

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { dateStyle: 'medium' })
const stateOf = (d: Dealer): Exclude<View, 'all'> => (d.profiles?.status === 'blocked' ? 'blocked' : d.approval_status)
const VIEWS: { key: View; label: string }[] = [
  { key: 'pending', label: 'Pending' }, { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' }, { key: 'blocked', label: 'Blocked' }, { key: 'all', label: 'All' },
]
const badge: Record<Exclude<View, 'all'>, string> = {
  pending: 'bg-[#F2B705] text-[#1F2A33]', approved: 'bg-[#cfe3d6] text-[#1d4d2f]',
  rejected: 'bg-[#dfe4e6] text-[#4b5963]', blocked: 'bg-[#f5d5d1] text-[#b3261e]',
}

export default function AdminDealersPage() {
  const { user } = useAuth()
  const [rows, setRows] = useState<Dealer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('pending')
  const [q, setQ] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      const { data, error: err } = await supabase
        .from('customers')
        .select('id, user_id, shop_name, gstin, approval_status, created_at, profiles(name, email, phone, status)')
        .order('created_at', { ascending: false })
      if (err) setError(navigator.onLine ? 'Could not load dealers. Please try again.' : "You're offline. Connect to the internet to manage dealers.")
      else setRows((data ?? []) as unknown as Dealer[])
      setLoading(false)
    })()
  }, [])

  const counts = useMemo(() => {
    const c: Record<View, number> = { pending: 0, approved: 0, rejected: 0, blocked: 0, all: rows.length }
    rows.forEach((d) => { c[stateOf(d)]++ })
    return c
  }, [rows])

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return rows.filter((d) => (view === 'all' || stateOf(d) === view) &&
      (!t || `${d.shop_name} ${d.gstin} ${d.profiles?.email ?? ''} ${d.profiles?.name ?? ''}`.toLowerCase().includes(t)))
  }, [rows, view, q])

  const setApproval = async (d: Dealer, approval: Approval) => {
    setBusyId(d.id); setError('')
    const { error: err } = await supabase.from('customers').update({ approval_status: approval }).eq('id', d.id)
    setBusyId(null)
    if (err) return setError('Could not update the dealer. Please try again.')
    setRows((cur) => cur.map((r) => (r.id === d.id ? { ...r, approval_status: approval } : r)))
  }

  const setBlocked = async (d: Dealer, blocked: boolean) => {
    setBusyId(d.id); setError('')
    const status = blocked ? 'blocked' : 'active'
    const { error: err } = await supabase.from('profiles').update({ status }).eq('id', d.user_id)
    setBusyId(null)
    if (err) return setError('Could not update the dealer. Please try again.')
    setRows((cur) => cur.map((r) => (r.id === d.id && r.profiles ? { ...r, profiles: { ...r.profiles, status } } : r)))
  }

  const confirm = (message: string, run: () => void) => { if (window.confirm(message)) run() }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-8">
      <h1 className="text-2xl font-bold text-[#2F4858]">Dealers</h1>
      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter dealers">
        {VIEWS.map((v) => (
          <button key={v.key} type="button" aria-pressed={view === v.key} onClick={() => setView(v.key)}
            className={`min-h-11 shrink-0 rounded-md px-4 text-sm font-semibold ${view === v.key ? 'bg-[#2F4858] text-white' : 'bg-white text-[#2F4858]'}`}>
            {v.label} ({counts[v.key]})
          </button>
        ))}
      </div>

      <div className="relative">
        <Search size={20} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#4b5963]" />
        <input type="search" aria-label="Search dealers" placeholder="Search shop, GSTIN, name or email" value={q} onChange={(e) => setQ(e.target.value)} className={`${input} pl-10`} />
      </div>

      {loading && <p>Loading…</p>}
      {!loading && !error && list.length === 0 && <p className="text-[#4b5963]">No dealers in this list.</p>}

      <ul className="space-y-3">
        {list.map((d) => {
          const state = stateOf(d)
          const busy = busyId === d.id
          const self = d.user_id === user?.id
          return (
            <li key={d.id} className="space-y-3 rounded-md bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold">{d.shop_name}</h2>
                  <p className="text-sm text-[#4b5963]">GSTIN {d.gstin} · Registered {when(d.created_at)}</p>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold capitalize ${badge[state]}`}>{state}</span>
              </div>

              <p className="text-sm">{d.profiles?.name} · {d.profiles?.phone ?? 'No phone'} · {d.profiles?.email}</p>

              <div className="flex flex-wrap gap-2">
                {state === 'pending' && (
                  <>
                    <button className={btnPrimary} disabled={busy || self} onClick={() => setApproval(d, 'approved')}><Check size={18} aria-hidden className="mr-1" />Approve</button>
                    <button className={btnGhost} disabled={busy || self} onClick={() => confirm(`Reject ${d.shop_name}?`, () => setApproval(d, 'rejected'))}><X size={18} aria-hidden className="mr-1" />Reject</button>
                  </>
                )}
                {state === 'approved' && (
                  <button className={btnGhost} disabled={busy || self} onClick={() => confirm(`Block ${d.shop_name}? They will not be able to sign in or send enquiries.`, () => setBlocked(d, true))}><ShieldOff size={18} aria-hidden className="mr-1" />Block</button>
                )}
                {state === 'rejected' && (
                  <button className={btnPrimary} disabled={busy || self} onClick={() => setApproval(d, 'approved')}><Check size={18} aria-hidden className="mr-1" />Approve</button>
                )}
                {state === 'blocked' && (
                  <button className={btnPrimary} disabled={busy || self} onClick={() => setBlocked(d, false)}><ShieldCheck size={18} aria-hidden className="mr-1" />Unblock</button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}