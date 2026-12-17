import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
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
import {
  calculateProductPricing,
  type QuantityDiscount,
} from '../lib/pricing'
import { btnGhost, btnPrimary, input } from '../styles/ui'

// ── Types ─────────────────────────────────────────────────────────────────────

type Status = 'new' | 'in_progress' | 'accepted' | 'rejected' | 'closed'

const statusInfo: Record<Status, { text: string; cls: string }> = {
  new:         { text: 'Sent',        cls: 'bg-[#F2B705] text-[#1F2A33]' },
  in_progress: { text: 'In progress', cls: 'bg-[#dbe7f3] text-[#1d3d5f]' },
  accepted:    { text: 'Accepted',    cls: 'bg-[#cfe3d6] text-[#1d4d2f]' },
  rejected:    { text: 'Rejected',    cls: 'bg-[#f3d4d1] text-[#8a1c14]' },
  closed:      { text: 'Closed',      cls: 'bg-[#dfe4e6] text-[#4b5963]' },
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

// ── Quantity input: type a number, applied on blur / Enter ────────────────────

const MAX_QTY = 9999

function QtyInput({ value, label, onCommit }: { value: number; label: string; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => { setDraft(String(value)) }, [value])

  // Returns the applied quantity, or null if the text isn't a number yet
  const apply = (raw: string): number | null => {
    const n = parseInt(raw, 10)
    if (Number.isNaN(n)) return null
    const v = Math.min(MAX_QTY, Math.max(1, n))
    if (v !== value) onCommit(v)
    return v
  }

  return (
    <input
      type="number" inputMode="numeric" min={1} max={MAX_QTY} step={1}
      aria-label={label}
      value={draft}
      onFocus={(e) => e.target.select()}
      onChange={(e) => { setDraft(e.target.value); apply(e.target.value) }}
      onBlur={() => setDraft(String(apply(draft) ?? value))}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur() } }}
      style={{ width: 64 }}
      className={`${input} px-1 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
    />
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function EnquiryPage() {
  const { items, setQty, remove, clear } = useStore()
  const { user, role, approvedDealer } = useAuth()
  const { products } = useCatalogue()
  const { pendingCount, syncing, lastSynced, refreshCount } = useOfflineSync()
  const [discountRules, setDiscountRules] = useState<
    Record<string, QuantityDiscount[]>
  >({})

  const [tab, setTab] = useState<'cart' | 'history'>(() => (items.length ? 'cart' : 'history'))
  // Name and phone come from the database; only extra notes are typed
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

  // History filter + sort
  const [statusFilter, setStatusFilter] = useState<Status | 'all'>('all')
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'open'>('newest')

  const statusCounts = useMemo(() => {
    const c: Partial<Record<Status, number>> = {}
    history?.forEach((h) => { c[h.status] = (c[h.status] ?? 0) + 1 })
    return c
  }, [history])

  const visible = useMemo(() => {
    if (!history) return null
    // "Open first": active enquiries on top, closed ones last
    const rank: Record<Status, number> = { new: 0, in_progress: 1, accepted: 1, rejected: 2, closed: 3 }
    const t = (iso: string) => Date.parse(iso)
    return history
      .filter((h) => statusFilter === 'all' || h.status === statusFilter)
      .sort((a, b) =>
        sortBy === 'oldest' ? t(a.created_at) - t(b.created_at)
        : sortBy === 'open' ? (rank[a.status] ?? 0) - (rank[b.status] ?? 0) || t(b.created_at) - t(a.created_at)
        : t(b.created_at) - t(a.created_at))
  }, [history, statusFilter, sortBy])

  const chips: { key: Status | 'all'; text: string; n: number }[] = [
    { key: 'all', text: 'All', n: history?.length ?? 0 },
    ...(Object.keys(statusInfo) as Status[]).map((s) => ({ key: s, text: statusInfo[s].text, n: statusCounts[s] ?? 0 })),
  ]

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

  useEffect(() => {
    const productIds = [
      ...new Set(
        items
          .map((item) => products.find((p) => p.sku === item.sku)?.id)
          .filter((id): id is string => !!id)
      ),
    ]

    if (!approvedDealer || productIds.length === 0) return

    let cancelled = false

    const loadDiscountRules = async () => {
      const { data, error } = await supabase
        .from('product_quantity_discounts')
        .select('product_id, min_quantity, discount_percentage')
        .in('product_id', productIds)
        .order('min_quantity', { ascending: true })

      if (cancelled) return

      if (error) {
        console.error('Could not load quantity discounts:', error.message)
        setDiscountRules({})
        return
      }

      const grouped: Record<string, QuantityDiscount[]> = {}

      for (const rule of data ?? []) {
        if (!grouped[rule.product_id]) {
          grouped[rule.product_id] = []
        }

        grouped[rule.product_id].push({
          min_quantity: Number(rule.min_quantity),
          discount_percentage: Number(rule.discount_percentage),
        })
      }

      setDiscountRules(grouped)
    }

    loadDiscountRules()

    return () => {
      cancelled = true
    }
  }, [items, products, approvedDealer])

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

  // Live status changes from the admin
  useEffect(() => {
    if (!user) return
    const ch = supabase.channel(`my-enquiries-${user.id}-${crypto.randomUUID()}`)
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

  const lines = items.map((i) => {
    const product = products.find((p) => p.sku === i.sku)

    const pricing = product
      ? calculateProductPricing(
          product.price,
          product.wholesaleDiscountPercentage,
          i.qty,
          discountRules[product.id] ?? [],
          approvedDealer
        )
      : null

    return {
      ...i,
      p: product,
      pricing,
    }
  })

  const total = lines.reduce(
    (sum, line) => sum + (line.pricing?.lineTotal ?? 0),
    0
  )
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

    // ── Offline path: save locally ────────────────────────────────────────────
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

    // ── Online path: submit to Supabase ───────────────────────────────────────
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
                  {l.p && l.pricing ? (
                    <div className="mt-1 space-y-1">
                      <p className="text-sm text-[#4b5963]">
                        Wholesale price: {inr(l.pricing.wholesalePrice)}
                      </p>

                      {approvedDealer && (
                        <p className="text-xs text-green-700">
                          Quantity discount: {l.pricing.quantityDiscount}%
                        </p>
                      )}

                      <p className="font-semibold">
                        Unit price: {inr(l.pricing.finalUnitPrice)}
                      </p>

                      <p className="text-sm font-medium">
                        Subtotal: {inr(l.pricing.lineTotal)}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-[#4b5963]">
                      No longer available
                    </p>
                  )}
                </div>
                {l.p && (
                  <>
                  <button type="button" className={btnGhost} aria-label="Decrease quantity" onClick={() => setQty(l.sku, l.qty - 1)}><Minus size={18} aria-hidden /></button>
                    <QtyInput value={l.qty} label={`Quantity for ${l.p.name}`} onCommit={(n) => setQty(l.sku, n)} />
                    <button type="button" className={btnGhost} aria-label="Increase quantity" onClick={() => setQty(l.sku, Math.min(MAX_QTY, l.qty + 1))}><Plus size={18} aria-hidden /></button>
                  </>
                )}
                <button type="button" className={btnGhost} aria-label={`Remove ${l.p?.name ?? l.sku}`} onClick={() => remove(l.sku)}><Trash2 size={18} aria-hidden /></button>
              </li>
            ))}
            <li className="flex justify-between px-3 font-bold">
              <span>Estimated total</span><span>{inr(total)}</span>
            </li>
          </ul>

          {/* Profile info: from the database, read-only */}
          {profileError && <p className="text-sm text-[#b3261e]">{profileError}</p>}
          {profile && (
            <div className="space-y-1 rounded-md bg-white p-3 text-sm">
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

          {/* Filter + sort */}
          {history && history.length > 0 && (
            <div className="space-y-2">
              <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by status">
                {chips.filter((c) => c.key === 'all' || c.n > 0 || statusFilter === c.key).map((c) => {
                  const on = statusFilter === c.key
                  return (
                    <button key={c.key} type="button" aria-pressed={on} onClick={() => setStatusFilter(c.key)}
                      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2F4858] ${
                        on ? 'border-[#2F4858] bg-[#2F4858] text-white' : 'border-[#c9d0d3] bg-white text-[#1F2A33] hover:bg-[#e6ebed]'}`}>
                      {c.text}
                      <span className={`text-xs ${on ? 'text-white/70' : 'text-[#4b5963]'}`}>{c.n}</span>
                    </button>
                  )
                })}
              </div>
              <select
                aria-label="Sort enquiries"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className={input}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="open">Open first</option>
              </select>
            </div>
          )}

          {histError && <p role="alert" className="text-sm text-[#b3261e]">{histError}</p>}
          {histLoading && !history && <p>Loading…</p>}
          {history && history.length === 0 && !histError && <p className="text-[#4b5963]">You haven't sent any enquiries yet.</p>}
          {history && history.length > 0 && visible?.length === 0 && <p className="text-[#4b5963]">No enquiries with this status.</p>}

          <ul className="space-y-3">
            {visible?.map((h) => {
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