import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import EnquiryChat from '../components/EnquiryChat'
import { btnGhost, btnPrimary, input } from '../styles/ui'

type Status = 'new' | 'in_progress' | 'accepted' | 'rejected' | 'closed'
type Enquiry = {
  id: string
  notes: string | null
  status: Status
  created_at: string
  created_by: string
  customers: { shop_name: string } | null
  sender: { name: string; phone: string | null } | null
  enquiry_items: { id: string; product_name_snapshot: string; sku_snapshot: string; requested_qty: number; unit_price_snapshot: number }[]
}

// Statuses an admin can pick. Old 'in_progress' rows are treated as Accepted.
const STATUSES: Status[] = ['new', 'accepted', 'rejected', 'closed']
const label: Record<Status, string> = { new: 'New', in_progress: 'Accepted', accepted: 'Accepted', rejected: 'Rejected', closed: 'Closed' }
const badge: Record<Status, string> = {
  new: 'bg-[#F2B705] text-[#1F2A33]',
  in_progress: 'bg-[#cfe3d6] text-[#1d4d2f]',
  accepted: 'bg-[#cfe3d6] text-[#1d4d2f]',
  rejected: 'bg-[#f3d4d1] text-[#8a1c14]',
  closed: 'bg-[#dfe4e6] text-[#4b5963]',
}
const chatNote: Record<'new' | 'rejected' | 'closed', string> = {
  new: 'Accept this enquiry to open the chat with the customer.',
  rejected: 'This enquiry was rejected, so chat is not available.',
  closed: 'This enquiry is closed, so chat is not available.',
}
const canChatWith = (s: Status) => s === 'in_progress' || s === 'accepted'

const inr = (n: number) => '₹' + n.toLocaleString('en-IN')
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export default function AdminInboxPage() {
  const { user } = useAuth()
  const [rows, setRows] = useState<Enquiry[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const [selId, setSelId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    const { data, error: err } = await supabase
      .from('enquiries')
      .select(`id, notes, status, created_at, created_by,
        customers(shop_name),
        sender:profiles(name, phone),
        enquiry_items(id, product_name_snapshot, sku_snapshot, requested_qty, unit_price_snapshot)`)
      .order('created_at', { ascending: false })
    if (err) setError(navigator.onLine ? 'Could not load enquiries. Please try again.' : "You're offline. Connect to the internet to see enquiries.")
    else setRows((data ?? []) as unknown as Enquiry[])
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  const visible = useMemo(
    () => rows.filter((r) => filter === 'all' || r.status === filter || (filter === 'accepted' && r.status === 'in_progress')),
    [rows, filter],
  )
  const sel = rows.find((r) => r.id === selId) ?? null
  const total = sel?.enquiry_items.reduce((n, i) => n + i.unit_price_snapshot * i.requested_qty, 0) ?? 0

  const setStatus = async (id: string, status: Status) => {
    if (status === 'closed' && !window.confirm('Close this enquiry? The chat messages will be permanently deleted.')) return
    if (status === 'rejected' && !window.confirm('Reject this enquiry? The customer will not be able to chat about it.')) return
    setSaving(true); setError('')
    const { error: err } = await supabase.from('enquiries').update({ status }).eq('id', id)
    setSaving(false)
    if (err) return setError('Could not update the status. Please try again.')
    setRows((cur) => cur.map((r) => (r.id === id ? { ...r, status } : r)))
  }

  // The first staff reply after acceptance marks the enquiry as in progress.
  const afterStaffMessage = async () => {
    if (!sel || sel.status !== 'accepted') return
    const { error: err } = await supabase.from('enquiries').update({ status: 'in_progress' }).eq('id', sel.id)
    if (!err) setRows((cur) => cur.map((r) => (r.id === sel.id ? { ...r, status: 'in_progress' } : r)))
  }
  return (
    <div className="flex flex-1 flex-col">
      <h1 className="px-4 pb-2 pt-4 text-2xl font-bold text-[#2F4858] md:px-6 md:pt-6">Enquiries</h1>
      {error && <p role="alert" className="bg-[#fbe9e7] px-4 py-2 text-sm text-[#b3261e]">{error}</p>}

      <div className="grid flex-1 grid-cols-1 md:grid-cols-[minmax(260px,1fr)_2fr]">
        <aside className={`border-r border-[#c9d0d3] bg-white p-3 ${selId ? 'hidden md:block' : ''}`}>
          <div className="mb-2 flex gap-2">
            <select aria-label="Filter by status" className={input} value={filter} onChange={(e) => setFilter(e.target.value as Status | 'all')}>
              <option value="all">All enquiries</option>
              {STATUSES.map((s) => <option key={s} value={s}>{label[s]}</option>)}
            </select>
            <button className={btnGhost} aria-label="Refresh" onClick={load}><RefreshCw size={20} aria-hidden /></button>
          </div>
          {loading && <p className="p-2 text-sm">Loading…</p>}
          {!loading && visible.length === 0 && !error && <p className="p-2 text-sm text-[#4b5963]">No enquiries yet.</p>}
          <ul>
            {visible.map((r) => (
              <li key={r.id}>
                <button onClick={() => setSelId(r.id)} aria-current={r.id === selId}
                  className={`min-h-11 w-full rounded-md p-2 text-left ${r.id === selId ? 'bg-[#e6ebed]' : 'hover:bg-[#f0f2f3]'}`}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{r.customers?.shop_name ?? 'Unknown shop'}</span>
                    <span className={`shrink-0 rounded-full px-2 text-xs font-semibold ${badge[r.status] ?? badge.new}`}>{label[r.status] ?? r.status}</span>
                  </span>
                  <span className="block text-sm text-[#4b5963]">{r.enquiry_items.length} items · {when(r.created_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className={`space-y-4 p-4 md:p-6 ${selId ? '' : 'hidden md:block'}`}>
          {!sel ? <p className="text-[#4b5963]">Select an enquiry to see its details.</p> : (
            <>
              <button className="inline-flex min-h-11 items-center gap-1 text-sm underline md:hidden" onClick={() => setSelId(null)}>
                <ArrowLeft size={18} aria-hidden /> All enquiries
              </button>
              <div>
                <h2 className="text-xl font-bold">{sel.customers?.shop_name ?? 'Unknown shop'}</h2>
                <p className="text-sm text-[#4b5963]">{sel.sender?.name} {sel.sender?.phone && `· ${sel.sender.phone}`} · {when(sel.created_at)}</p>
              </div>

              <ul className="divide-y divide-[#e6ebed] rounded-md bg-white px-3">
                {sel.enquiry_items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-3 py-2">
                    <span>{i.requested_qty} × {i.product_name_snapshot} <span className="text-sm text-[#4b5963]">({i.sku_snapshot})</span></span>
                    <span className="shrink-0">{inr(i.unit_price_snapshot * i.requested_qty)}</span>
                  </li>
                ))}
                <li className="flex justify-between py-2 font-bold"><span>Total</span><span>{inr(total)}</span></li>
              </ul>

              {sel.notes && (
                <div className="rounded-md bg-[#f1f4f5] p-3">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#4b5963]">Customer notes</p>
                  <p className="whitespace-pre-line text-sm">{sel.notes}</p>
                </div>
              )}

              {/* Status controls */}
              <div className="space-y-2">
                {sel.status === 'new' && (
                  <div className="flex gap-2">
                    <button type="button" className={`${btnPrimary} flex-1 disabled:opacity-60`} disabled={saving} onClick={() => setStatus(sel.id, 'accepted')}>Accept</button>
                    <button type="button" className={`${btnGhost} flex-1 disabled:opacity-60`} disabled={saving} onClick={() => setStatus(sel.id, 'rejected')}>Reject</button>
                  </div>
                )}
                <label className="block text-sm font-medium">Status
                  <select className={`${input} mt-1`} value={sel.status === 'in_progress' ? 'accepted' : sel.status} disabled={saving}
                    onChange={(e) => setStatus(sel.id, e.target.value as Status)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{label[s]}</option>)}
                  </select>
                </label>
              </div>

              {/* Chat: only for accepted enquiries */}
              {user && (
                <div className="space-y-2 border-t border-[#e6ebed] pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#4b5963]">Chat</p>
                  {canChatWith(sel.status) ? (
                    <EnquiryChat enquiryId={sel.id} ownerId={sel.created_by} userId={user.id} status={sel.status} viewer="staff"
                      onSent={afterStaffMessage}
                      onStatus={(st) => setRows((cur) => cur.map((r) => (r.id === sel.id ? { ...r, status: st } : r)))} />
                  ) : (
                    <p className="rounded-md bg-[#f1f4f5] p-3 text-sm text-[#4b5963]">
                      {chatNote[sel.status as keyof typeof chatNote] ?? 'Chat is not available for this enquiry.'}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}