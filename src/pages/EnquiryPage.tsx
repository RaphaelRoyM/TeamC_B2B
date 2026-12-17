import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Loader2, Minus, Plus, RefreshCw, Trash2, WifiOff } from 'lucide-react'
import { v4 as uuidv4 } from 'uuid'
import EnquiryChat from '../components/EnquiryChat'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { inr, useCatalogue } from '../lib/Catalogue'
import { useStore } from './Store'
import { db } from '../lib/db'
import { useOfflineSync } from '../lib/offlineSync'
import { btnGhost, btnPrimary, input } from '../styles/ui'

// ── Types ─────────────────────────────────────────────────────────────────────

type Status = 'new' | 'in_progress' | 'accepted' | 'rejected' | 'closed'

const statusInfo: Record<Status, { text: string; cls: string }> = {
  new:         { text: 'Sent',     cls: 'bg-[#F2B705] text-[#1F2A33]' },
  in_progress: { text: 'In progress', cls: 'bg-[#dbe7f3] text-[#1d3d5f]' },
  accepted:    { text: 'Accepted', cls: 'bg-[#cfe3d6] text-[#1d4d2f]' },
  rejected:    { text: 'Rejected', cls: 'bg-[#f3d4d1] text-[#8a1c14]' },
  closed:      { text: 'Closed',   cls: 'bg-[#dfe4e6] text-[#4b5963]' },
}

const canChatWith = (s: Status) => s === 'in_progress' || s === 'accepted'

const chatNote: Record<Exclude<Status, 'in_progress' | 'accepted'>, string> = {
  new:      'Chat opens once the distributor accepts your enquiry.',
  rejected: 'This enquiry was rejected, so chat is not available.',
  closed:   'This enquiry is closed, so chat is not available.',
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

// ── Component ─────────────────────────────────────────────────────────────────

export default function EnquiryPage() {
  const { items, setQty, remove, clear } = useStore()
  const { user, role, approvedDealer } = useAuth()
  const { products } = useCatalogue()
  const { pendingCount, syncing, lastSynced, refreshCount } = useOfflineSync()

  const [tab, setTab] = useState<'cart' | 'history'>(() => (items.length ? 'cart' : 'history'))

  // Coworker's profile-based form — name and phone fetched from DB, only extra notes entered manually
  const [extraNotes, setExtraNotes] = useState('')
  const [profile, setProfile] = useState<{ name: string; phone: string } | null>(null)
  const [profileError, setProfileError] = useState('')

  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<{ ref: string; summary: string; queued?: boolean } | null>(null)

  const [history, setHistory] = useState<Enq[] | null>(null)
  const [histError, setHistError] = useState('')
  const [histLoading, setHistLoading] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  // Load dealer profile (name + phone) from DB
  useEffect(() => {
    if (!user) return
    supabase
      .from('profiles')
      .select('name, phone')
      .eq('id', user.id)
      .single()
      .then(({ data, error: err }) => {
        if (err || !data) { setProfileError('Could not load your profile details.'); return }
        setProfile({ name: data.name ?? '', phone: data.phone ?? '' })
      })
  }, [user])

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
    if (!user) return
    const ch = supabase.channel(`my-enquiries-${user.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'enquiries', filter: `created_by=eq.${user.id}` },
        (p) => {
          const n = p.new as { id: string; status: Status }
          setHistory((cur) => cur?.map((x) => (x.id === n.id ? { ...x, status: n.status } : x)) ?? cur)
        })
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [user])
  // Reload history after offline sync completes
  useEffect(() => { if (lastSynced > 0) loadHistory() }, [lastSynced])

  const lines = items.map((i) => ({ ...i, p: products.find((x) => x.sku === i.sku) }))
  const unit = (p: NonNullable<(typeof lines)[number]['p']>) => (approvedDealer && p.dealerPrice != null ? p.dealerPrice : p.price)
  const total = lines.reduce((n, l) => n + (l.p ? unit(l.p) * l.qty : 0), 0)
  const summary = `Enquiry from ${profile?.name ?? ''}:\n` + lines.filter((l) => l.p).map((l) => `${l.qty} x ${l.p!.name} (${l.sku})`).join('\n')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')

    const sendable = lines.filter((l) => l.p).map((l) => ({ product_id: l.p!.id, quantity: l.qty }))
    if (!sendable.length) return setError('None of these products are available any more. Remove them and add others.')

    const notes = [
      profile?.name   && `Customer: ${profile.name}`,
      profile?.phone  && `Phone: ${profile.phone}`,
      extraNotes.trim() && extraNotes.trim(),
    ].filter(Boolean).join('\n')

    // ── Offline path — save to Dexie ─────────────────────────────────────────
    if (!navigator.onLine) {
      const id = uuidv4()
      await db.offline_enquiries.add({
        id,
        items: sendable,
        notes,
        created_at: new Date().toISOString(),
        retry_count: 0,
      })
      await refreshCount()
      setSent({ ref: id.slice(0, 8).toUpperCase(), summary, queued: true })
      clear()
      setExtraNotes('')
      setTab('history')
      return
    }

    // ── Online path — submit to Supabase ──────────────────────────────────────
    setBusy(true)
    const { data, error: err } = await supabase.rpc('submit_enquiry', { p_items: sendable, p_notes: notes })
    setBusy(false)
    if (err) return setError(friendly(err.message))
    setSent({ ref: String(data).slice(0, 8).toUpperCase(), summary })
    clear()
    setExtraNotes('')
    setTab('history')
    loadHistory()
  }

  const tabBtn = (key: 'cart' | 'history', label: string) => (
    <button type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
      className={`min-h-11 flex-1 rounded-md px-4 text-sm font-semibold ${tab === key ? 'bg-[#2F4858] text-white' : 'bg-white text-[#2F4858]'}`}>
      {label}
    </button>
  )

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-4 md:p-8">
      <h1 className="text-xl font-bold">Enquiries</h1>

      {/* Offline queue banner */}
      {pendingCount > 0 && (
        <div role="status" className="flex items-center gap-2 rounded-md bg-[#fff3cd] px-3 py-2 text-sm text-[#856404]">
          <WifiOff size={16} aria-hidden className="shrink-0" />
          <span>
            {syncing
              ? 'Syncing your offline enquiries…'
              : `${pendingCount} enquiry${pendingCount > 1 ? 's' : ''} queued offline — will send when you're back online.`}
          </span>
          {syncing && <Loader2 size={14} className="animate-spin shrink-0" aria-hidden />}
        </div>
      )}

      {/* Sync success banner */}
      {lastSynced > 0 && pendingCount === 0 && (
        <div role="status" className="rounded-md bg-[#cfe3d6] px-3 py-2 text-sm text-[#1d4d2f]">
          ✓ {lastSynced} offline enquiry{lastSynced > 1 ? 's' : ''} sent successfully.
        </div>
      )}

      <div className="flex gap-2" role="group" aria-label="Enquiry view">
        {tabBtn('cart', `Cart (${items.length})`)}
        {tabBtn('history', `My enquiries${history ? ` (${history.length})` : ''}`)}
      </div>

      {/* Submission confirmation */}
      {sent && (
        <div role="status" className="space-y-2 rounded-md bg-[#cfe3d6] p-3 text-sm text-[#1d4d2f]">
          {sent.queued ? (
            <p>
              <WifiOff size={14} className="mr-1 inline" aria-hidden />
              You're offline. Enquiry <strong>{sent.ref}</strong> has been saved and will be sent automatically when you reconnect.
            </p>
          ) : (
            <p>Enquiry <strong>{sent.ref}</strong> sent. You will see the reply here once the quote is ready.</p>
          )}
          <a className="underline" href={`https://wa.me/?text=${encodeURIComponent(sent.summary)}`} target="_blank" rel="noreferrer">
            Share on WhatsApp
          </a>
        </div>
      )}

      {/* ── Cart tab ── */}
      {tab === 'cart' && (!items.length ? (
        <div className="space-y-3">
          <p>Your cart is empty.</p>
          <Link className={btnPrimary} to="/products">Browse products</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <ul className="space-y-2">
            {lines.map((l) => (
              <li key={l.sku} className="flex items-center gap-2 rounded-md bg-white p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.p?.name ?? l.sku}</p>
                  <p className="text-sm text-[#4b5963]">{l.p ? inr(unit(l.p)) : 'No longer available'}</p>
                </div>
                {l.p && (
                  <>
                    <button type="button" className={btnGhost} aria-label="Decrease quantity" onClick={() => setQty(l.sku, l.qty - 1)}><Minus size={18} aria-hidden /></button>
                    <span className="w-6 text-center">{l.qty}</span>
                    <button type="button" className={btnGhost} aria-label="Increase quantity" onClick={() => setQty(l.sku, l.qty + 1)}><Plus size={18} aria-hidden /></button>
                  </>
                )}
                <button type="button" className={btnGhost} aria-label={`Remove ${l.p?.name ?? l.sku}`} onClick={() => remove(l.sku)}><Trash2 size={18} aria-hidden /></button>
              </li>
            ))}
            <li className="flex justify-between px-3 font-bold">
              <span>Estimated total</span><span>{inr(total)}</span>
            </li>
          </ul>

          {/* Profile info — pre-filled from DB, read-only */}
          {profileError && <p className="text-sm text-[#b3261e]">{profileError}</p>}
          {profile && (
            <div className="rounded-md bg-white p-3 text-sm space-y-1">
              <p className="font-medium text-[#2F4858]">Submitting as</p>
              <p>{profile.name}{profile.phone && ` · ${profile.phone}`}</p>
            </div>
          )}

          <label className="block text-sm font-medium">Notes
            <textarea
              className={`${input} mt-1 min-h-24 py-2`}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="Any additional notes for this enquiry…"
            />
          </label>

          {role === 'dealer' && !approvedDealer && <p className="text-sm">Your shop is awaiting approval. You can send enquiries once it is approved.</p>}
          {(role === 'staff' || role === 'admin') && <p className="text-sm">Staff accounts can't send enquiries. Sign in with an approved dealer account to submit.</p>}
          {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}

          <button className={`${btnPrimary} w-full disabled:opacity-60`} type="submit" disabled={busy || !approvedDealer}>
            {busy ? 'Sending…' : 'Submit enquiry'}
          </button>
          {!navigator.onLine && (
            <p className="text-center text-xs text-[#b3261e]">
              You're offline — your request will be saved and sent when network is available.
            </p>
          )}
          <a className={`${btnGhost} w-full`} href={`https://wa.me/?text=${encodeURIComponent(summary)}`} target="_blank" rel="noreferrer">
            Share on WhatsApp
          </a>
        </form>
      ))}

      {/* ── History tab ── */}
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
                      <ul className="divide-y divide-[#e6ebed] text-sm">
                        {h.enquiry_items.map((i) => (
                          <li key={i.id} className="flex justify-between gap-3 py-2">
                            <span>{i.requested_qty} × {i.product_name_snapshot} <span className="text-[#4b5963]">({i.sku_snapshot})</span></span>
                            <span className="shrink-0">{inr(i.unit_price_snapshot * i.requested_qty)}</span>
                          </li>
                        ))}
                        <li className="flex justify-between py-2 font-bold"><span>Total</span><span>{inr(sum)}</span></li>
                      </ul>
                      {h.notes && (
                        <div className="rounded-md bg-[#f1f4f5] p-3">
                          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[#4b5963]">Your notes</p>
                          <p className="whitespace-pre-line text-sm text-[#1F2A33]">{h.notes}</p>
                        </div>
                      )}

                      {user && (
                        <div className="space-y-2 border-t border-[#e6ebed] pt-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[#4b5963]">Chat</p>
                          {chatOpen ? (
                            <EnquiryChat
                              enquiryId={h.id} ownerId={user.id} userId={user.id}
                              status={h.status} viewer="dealer"
                              onStatus={(s) => setHistory((cur) => cur?.map((x) => x.id === h.id ? { ...x, status: s } : x) ?? cur)}
                            />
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
