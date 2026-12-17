import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'

type Msg = { enquiry_id: string; created_at: string }
type Ctx = {
  total: number
  counts: Record<string, number>
  setActive: (enquiryId: string | null) => void
  isActive: (enquiryId: string) => boolean
}

const UnreadContext = createContext<Ctx>({ total: 0, counts: {}, setActive: () => {}, isActive: () => false })
export const useUnread = () => useContext(UnreadContext)

const storeKey = (uid: string) => `enquiry-seen-${uid}`
const ms = (iso: string) => Date.parse(iso)

export function UnreadProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [seen, setSeen] = useState<Record<string, string>>({}) // enquiryId -> last read time; '*' = baseline
  const active = useRef<string | null>(null)
  const msgsRef = useRef<Msg[]>([])
  msgsRef.current = msgs

  const mark = useCallback((enquiryId: string, at: string) => {
    setSeen((cur) => {
      if (cur[enquiryId] && ms(cur[enquiryId]) >= ms(at)) return cur
      const next = { ...cur, [enquiryId]: at }
      if (user) try { localStorage.setItem(storeKey(user.id), JSON.stringify(next)) } catch { /* ignore */ }
      return next
    })
  }, [user])

  const markLatest = useCallback((enquiryId: string) => {
    const latest = msgsRef.current.filter((m) => m.enquiry_id === enquiryId).sort((a, b) => ms(b.created_at) - ms(a.created_at))[0]
    if (latest) mark(enquiryId, latest.created_at)
  }, [mark])

  const setActive = useCallback((enquiryId: string | null) => {
    active.current = enquiryId
    if (enquiryId) markLatest(enquiryId)
  }, [markLatest])
  const isActive = useCallback((enquiryId: string) => active.current === enquiryId, [])

  // Load the persisted "seen" map. First run: messages before now count as read.
  useEffect(() => {
    setMsgs([])
    if (!user) { setSeen({}); return }
    let stored: Record<string, string> = {}
    try { stored = JSON.parse(localStorage.getItem(storeKey(user.id)) ?? '{}') } catch { /* ignore */ }
    if (!stored['*']) {
      stored['*'] = new Date().toISOString()
      try { localStorage.setItem(storeKey(user.id), JSON.stringify(stored)) } catch { /* ignore */ }
    }
    setSeen(stored)
  }, [user])

  // Messages from the other side: history + live
  useEffect(() => {
    if (!user) return
    let off = false
    const since = new Date(Date.now() - 90 * 864e5).toISOString()
    const k = (m: Msg) => `${m.enquiry_id}|${m.created_at}`

    supabase.from('enquiry_responses').select('enquiry_id, created_at')
      .neq('responder_id', user.id).gte('created_at', since)
      .order('created_at', { ascending: false }).limit(1000)
      .then(({ data }) => {
        if (off || !data) return
        setMsgs((cur) => { const keys = new Set(cur.map(k)); return [...cur, ...(data as Msg[]).filter((d) => !keys.has(k(d)))] })
      })

    const ch = supabase.channel(`unread-${user.id}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'enquiry_responses' }, (p) => {
        const m = p.new as { enquiry_id: string; responder_id: string; created_at: string }
        if (m.responder_id === user.id) return
        setMsgs((cur) => [...cur, { enquiry_id: m.enquiry_id, created_at: m.created_at }])
        if (active.current === m.enquiry_id && !document.hidden) mark(m.enquiry_id, m.created_at)
      })
      .subscribe()

    // Returning to the tab with a chat open counts as reading it
    const onVisible = () => { if (!document.hidden && active.current) markLatest(active.current) }
    document.addEventListener('visibilitychange', onVisible)

    return () => { off = true; supabase.removeChannel(ch); document.removeEventListener('visibilitychange', onVisible) }
  }, [user, mark, markLatest])

  const counts = useMemo(() => {
    const out: Record<string, number> = {}
    for (const m of msgs) {
      const since = seen[m.enquiry_id] ?? seen['*']
      if (since && ms(m.created_at) > ms(since)) out[m.enquiry_id] = (out[m.enquiry_id] ?? 0) + 1
    }
    return out
  }, [msgs, seen])
  const total = useMemo(() => Object.values(counts).reduce((n, c) => n + c, 0), [counts])

  const value = useMemo(() => ({ total, counts, setActive, isActive }), [total, counts, setActive, isActive])
  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>
}