import { useEffect, useRef, useState } from 'react'
import { Bell, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useUnread } from '../lib/unread'


type Toast = { id: number; title: string; body: string }

const statusText: Record<string, string> = {
  new: 'Sent', in_progress: 'In progress', accepted: 'Accepted', rejected: 'Rejected', closed: 'Closed',
}
const statusHint: Record<string, string> = {
  in_progress: 'Chat is now open.',
  accepted: 'Chat is now open.',
  rejected: 'This enquiry was rejected.',
  closed: 'This enquiry was closed.',
}
const ref = (id: string) => id.slice(0, 8).toUpperCase()

export default function NotificationHost() {
  const { user, isStaff } = useAuth()
  const [toasts, setToasts] = useState<Toast[]>([])
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  )
  const seq = useRef(0)
  const known = useRef(new Map<string, string>())
  const { isActive } = useUnread() 

  const notify = (title: string, body: string) => {
    const id = ++seq.current
    setToasts((c) => [...c.slice(-3), { id, title, body }])
    setTimeout(() => setToasts((c) => c.filter((t) => t.id !== id)), 8000)
    if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body })
    }
  }
  const notifyRef = useRef(notify)
  notifyRef.current = notify

  useEffect(() => {
    if (!user) return
    let off = false
    known.current.clear()

    // Seed known statuses (row-level security limits dealers to their own enquiries)
    supabase.from('enquiries').select('id, status').then(({ data }) => {
      if (off) return
      data?.forEach((r) => known.current.set(r.id, r.status))
    })

    const ch = supabase.channel(`notify-${user.id}-${crypto.randomUUID()}`)
      // Status changes -> notify the dealer
      
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'enquiries' }, (p) => {
        const r = p.new as { id: string; status: string; created_by: string }
        const prev = known.current.get(r.id)
        known.current.set(r.id, r.status)
        if (isStaff || r.created_by !== user.id || prev === r.status) return
        notifyRef.current(
          `Enquiry ${ref(r.id)}: ${statusText[r.status] ?? r.status}`,
          statusHint[r.status] ?? 'The status was updated.',
        )
      })
      // New enquiries -> notify staff, remember the dealer's own
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'enquiries' }, (p) => {
        const r = p.new as { id: string; status: string; created_by: string }
        known.current.set(r.id, r.status)
        if (isStaff) notifyRef.current('New enquiry', `Enquiry ${ref(r.id)} was received.`)
      })
      // Chat messages -> notify the other side
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'enquiry_responses' }, (p) => {
        const m = p.new as { enquiry_id: string; responder_id: string; message: string }
        if (m.responder_id === user.id) return
        if (!isStaff && !known.current.has(m.enquiry_id)) return // not this dealer's enquiry
        if (isActive(m.enquiry_id) && !document.hidden) return    // chat is open and visible, no toast needed
        const text = m.message.length > 100 ? m.message.slice(0, 100) + '…' : m.message
        notifyRef.current(`New message on enquiry ${ref(m.enquiry_id)}`, text)
      })
      .subscribe((status, err) => console.log('notify channel:', status, err))

    return () => { off = true; supabase.removeChannel(ch) }
  }, [user, isStaff, isActive])
  
  return (
    <>
      <div aria-live="polite" className="pointer-events-none fixed right-3 top-3 z-[60] flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} role="status" className="pointer-events-auto flex items-start gap-2 rounded-lg bg-[#2F4858] p-3 text-white shadow-lg">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t.title}</p>
              <p className="break-words text-sm text-white/80">{t.body}</p>
            </div>
            <button type="button" aria-label="Dismiss" className="rounded p-1 hover:bg-white/10"
              onClick={() => setToasts((c) => c.filter((x) => x.id !== t.id))}>
              <X size={16} aria-hidden />
            </button>
          </div>
        ))}
      </div>

      {user && perm === 'default' && (
        <button type="button" onClick={async () => setPerm(await Notification.requestPermission())}
          className="fixed bottom-20 right-3 z-[60] inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-[#2F4858] shadow-lg ring-1 ring-[#c9d0d3] md:bottom-3">
          <Bell size={16} aria-hidden /> Enable alerts
        </button>
      )}
    </>
  )
}