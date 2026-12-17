import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Minus, Plus, RefreshCw, Trash2 } from 'lucide-react'
import EnquiryChat from '../components/EnquiryChat'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { inr, useCatalogue } from '../lib/Catalogue'
import { useStore } from './Store'
import { btnGhost, btnPrimary, input } from '../styles/ui'

type Status = 'new' | 'in_progress' | 'accepted' | 'rejected' | 'closed'

const statusInfo: Record<Status, { text: string; cls: string }> = {
  new: { text: 'Sent', cls: 'bg-[#F2B705] text-[#1F2A33]' },
  in_progress: { text: 'Accepted', cls: 'bg-[#cfe3d6] text-[#1d4d2f]' },
  accepted: { text: 'Accepted', cls: 'bg-[#cfe3d6] text-[#1d4d2f]' },
  rejected: { text: 'Rejected', cls: 'bg-[#f3d4d1] text-[#8a1c14]' },
  closed: { text: 'Closed', cls: 'bg-[#dfe4e6] text-[#4b5963]' },
}

// Chat is open only for these statuses
const canChatWith = (s: Status) => s === 'in_progress' || s === 'accepted'

// Shown instead of the chat for every other status
const chatNote: Record<Exclude<Status, 'in_progress' | 'accepted'>, string> = {
  new: 'Chat opens once the distributor accepts your enquiry.',
  rejected: 'This enquiry was rejected, so chat is not available.',
  closed: 'This enquiry is closed, so chat is not available.',
}

type Enq = {
  id: string; notes: string | null; status: Status; created_at: string
  enquiry_items: { id: string; product_name_snapshot: string; sku_snapshot: string; requested_qty: number; unit_price_snapshot: number }[]
}

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

function friendly(message: string) {
  if (/not approved|not active/i.test(message)) return 'Your dealer account is not approved yet. You can send enquiries once the distributor approves it.'
  if (/log in/i.test(message)) return 'Please sign in first.'
  return 'Could not send the enquiry. Please try again.'
}

export default function EnquiryPage() {
  const { items, setQty, remove, clear } = useStore()
  const { user, role, approvedDealer } = useAuth()
  const { products } = useCatalogue()
  const [tab, setTab] = useState<'cart' | 'history'>(() => (items.length ? 'cart' : 'history'))
  const [extraNotes, setExtraNotes] = useState('')
  const [profile, setProfile] = useState<{ name: string; phone: string } | null>(null)
  const [profileError, setProfileError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<{ ref: string; summary: string } | null>(null)

  const [history, setHistory] = useState<Enq[] | null>(null)
  const [histError, setHistError] = useState('')
  const [histLoading, setHistLoading] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const loadHistory = useCallback(async () => {
    if (!user) return
    setHistLoading(true); setHistError('')
    const { data, error: err } = await supabase
      .from('enquiries')
      .select('id, notes, status, created_at, enquiry_items(id, product_name_snapshot, sku_snapshot, requested_qty, unit_price_snapshot)')
      .eq('created_by', user.id)
      .order('created_at', { ascending: false })
    if (err) setHistError(navigator.onLine ? 'Could not load your enquiries. Please try again.' : "You're offline. Connect to the internet to see your enquiries.")
    else { const rows = (data ?? []) as unknown as Enq[]; setHistory(rows); setOpenId((prev) => prev ?? rows[0]?.id ?? null) }
    setHistLoading(false)
  }, [user])
  useEffect(() => { loadHistory() }, [loadHistory])

  useEffect(() => {
    setProfile(null); setProfileError('')
    if (!user) return
    let off = false
    supabase.from('profiles').select('name, phone').eq('id', user.id).single()
      .then(({ data, error: err }) => {
        if (off) return
        if (err || !data) setProfileError('Could not load your account details. Please try again.')
        else setProfile({ name: data.name ?? '', phone: data.phone ?? '' })
      })
    return () => { off = true }
  }, [user])

  const lines = items.map((i) => ({ ...i, p: products.find((x) => x.sku === i.sku) }))
  const unit = (p: NonNullable<(typeof lines)[number]['p']>) => (approvedDealer && p.dealerPrice != null ? p.dealerPrice : p.price)
  const total = lines.reduce((n, l) => n + (l.p ? unit(l.p) * l.qty : 0), 0)
  const summary = `Enquiry from ${profile?.name ?? ''}:\n` + lines.filter((l) => l.p).map((l) => `${l.qty} x ${l.p!.name} (${l.sku})`).join('\n')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!navigator.onLine) return setError("You're offline. Your enquiry is still in the cart. Send it when you're back online.")
    if (!profile?.name) return setError('Your account has no name on file. Please update your profile first.')
    const sendable = lines.filter((l) => l.p).map((l) => ({ product_id: l.p!.id, quantity: l.qty }))
    if (!sendable.length) return setError('None of these products are available any more. Remove them and add others.')
    const notes = [`Customer: ${profile.name}`, profile.phone && `Phone: ${profile.phone}`, extraNotes.trim()].filter(Boolean).join('\n')

    setBusy(true)
    const { data, error: err } = await supabase.rpc('submit_enquiry', { p_items: sendable, p_notes: notes })
    setBusy(false)
    if (err) return setError(friendly(err.message))
    setSent({ ref: String(data).slice(0, 8).toUpperCase(), summary })
    clear(); setExtraNotes('')
    setTab('history'); loadHistory()
  }

  const tabBtn = (key: 'cart' | 'history', label: string) => (
    <button type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
      className={`min-h-11 flex-1 rounded-md px-4 text-sm font-semibold ${tab === key ? 'bg-[#2F4858] text-white' : 'bg-white text-[#2F4858]'}`}>{label}</button>
  )

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-4 md:p-8">
      <h1 className="text-xl font-bold">Enquiries</h1>
      <div className="flex gap-2" role="group" aria-label="Enquiry view">
        {tabBtn('cart', `Cart (${items.length})`)}
        {tabBtn('history', `My enquiries${history ? ` (${history.length})` : ''}`)}
      </div>

      {sent && (
        <div role="status" className="space-y-2 rounded-md bg-[#cfe3d6] p-3 text-sm text-[#1d4d2f]">
          <p>Enquiry <strong>{sent.ref}</strong> sent. You will see the reply here once the quote is ready.</p>
          <a className="underline" href={`https://wa.me/?text=${encodeURIComponent(sent.summary)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
        </div>
      )}

      {tab === 'cart' && (!items.length ? (
        <div className="space-y-3"><p>Your cart is empty.</p><Link className={btnPrimary} to="/products">Browse products</Link></div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ul className="space-y-2">
            {lines.map((l) => (
              <li key={l.sku} className="flex items-center gap-2 rounded-md bg-white p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.p?.name ?? l.sku}</p>
                  <p className="text-sm text-[#4b5963]">{l.p ? inr(unit(l.p)) : 'No longer available'}</p>
                </div>
                {l.p && <>
                  <button type="button" className={btnGhost} aria-label="Decrease quantity" onClick={() => setQty(l.sku, l.qty - 1)}><Minus size={18} aria-hidden /></button>
                  <span className="w-6 text-center">{l.qty}</span>
                  <button type="button" className={btnGhost} aria-label="Increase quantity" onClick={() => setQty(l.sku, l.qty + 1)}><Plus size={18} aria-hidden /></button>
                </>}
                <button type="button" className={btnGhost} aria-label={`Remove ${l.p?.name ?? l.sku}`} onClick={() => remove(l.sku)}><Trash2 size={18} aria-hidden /></button>
              </li>
            ))}
            <li className="flex justify-between px-3 font-bold"><span>Estimated total</span><span>{inr(total)}</span></li>
          </ul>

          <label className="block text-sm font-medium">Customer name
            <input readOnly aria-readonly="true" className={`${input} mt-1 cursor-not-allowed bg-[#f1f4f5] text-[#4b5963]`} value={profile?.name ?? ''} placeholder={profile ? '' : 'Loading…'} />
          </label>
          <label className="block text-sm font-medium">Phone
            <input readOnly aria-readonly="true" className={`${input} mt-1 cursor-not-allowed bg-[#f1f4f5] text-[#4b5963]`} type="tel" value={profile?.phone ?? ''} placeholder={profile ? '' : 'Loading…'} />
          </label>
          {profileError && <p role="alert" className="text-sm text-[#b3261e]">{profileError}</p>}
          <label className="block text-sm font-medium">Notes
            <textarea className={`${input} mt-1 min-h-24 py-2`} value={extraNotes} onChange={(e) => setExtraNotes(e.target.value)} />
          </label>

          {role === 'dealer' && !approvedDealer && <p className="text-sm">Your shop is awaiting approval. You can send enquiries once it is approved.</p>}
          {(role === 'staff' || role === 'admin') && <p className="text-sm">Staff accounts can't send enquiries. Sign in with an approved dealer account to submit.</p>}
          {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}

          <button className={`${btnPrimary} w-full disabled:opacity-60`} type="submit" disabled={busy || !approvedDealer || !profile?.name}>{busy ? 'Sending…' : 'Submit enquiry'}</button>
          <a className={`${btnGhost} w-full`} href={`https://wa.me/?text=${encodeURIComponent(summary)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
        </form>
      ))}

      {tab === 'history' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#4b5963]">Your sent enquiries. Chat opens once an enquiry is accepted.</p>
            <button type="button" className={btnGhost} aria-label="Refresh enquiries" onClick={loadHistory}><RefreshCw size={18} aria-hidden /></button>
          </div>
          {histError && <p role="alert" className="text-sm text-[#b3261e]">{histError}</p>}
          {histLoading && !history && <p>Loading…</p>}
          {history && history.length === 0 && !histError && <p className="text-[#4b5963]">You haven't sent any enquiries yet.</p>}

          <ul className="space-y-3">
            {history?.map((h) => {
              const sum = h.enquiry_items.reduce((n, i) => n + i.unit_price_snapshot * i.requested_qty, 0)
              const open = openId === h.id
              const st = statusInfo[h.status] ?? statusInfo.new
              const chatOpen = canChatWith(h.status)
              return (
                <li key={h.id} className="rounded-md bg-white">
                  <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : h.id)}
                    className="flex min-h-14 w-full items-center justify-between gap-3 p-3 text-left">
                    <span className="min-w-0">
                      <span className="block font-semibold">Enquiry {h.id.slice(0, 8).toUpperCase()}</span>
                      <span className="block text-sm text-[#4b5963]">{when(h.created_at)} · {h.enquiry_items.length} items</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${st.cls}`}>{st.text}</span>
                      <ChevronDown size={18} aria-hidden className={open ? 'rotate-180' : ''} />
                    </span>
                  </button>

                  {open && (
                    <div className="space-y-4 border-t border-[#e6ebed] p-3">
                      {/* Items */}
                      <ul className="divide-y divide-[#e6ebed] text-sm">
                        {h.enquiry_items.map((i) => (
                          <li key={i.id} className="flex justify-between gap-3 py-2">
                            <span>{i.requested_qty} × {i.product_name_snapshot} <span className="text-[#4b5963]">({i.sku_snapshot})</span></span>
                            <span className="shrink-0">{inr(i.unit_price_snapshot * i.requested_qty)}</span>
                          </li>
                        ))}
                        <li className="flex justify-between py-2 font-bold"><span>Total</span><span>{inr(sum)}</span></li>
                      </ul>

                      {/* Notes sent with the enquiry: separate block, shown before the chat */}
                      {h.notes && (
                        <div className="rounded-md bg-[#f1f4f5] p-3">
                          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#4b5963]">Your notes</p>
                          <p className="whitespace-pre-line text-sm text-[#1F2A33]">{h.notes}</p>
                        </div>
                      )}

                      {/* Chat section: appears only when accepted / in progress */}
                      {user && (
                        <div className="space-y-2 border-t border-[#e6ebed] pt-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[#4b5963]">Chat</p>
                          {chatOpen ? (
                            <EnquiryChat enquiryId={h.id} ownerId={user.id} userId={user.id} status={h.status} viewer="dealer"
                              onStatus={(s) => setHistory((cur) => cur?.map((x) => (x.id === h.id ? { ...x, status: s } : x)) ?? cur)} />
                          ) : (
                            <p className="rounded-md bg-[#f1f4f5] p-3 text-sm text-[#4b5963]">
                              {chatNote[h.status as keyof typeof chatNote] ?? 'Chat is not available for this enquiry.'}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}