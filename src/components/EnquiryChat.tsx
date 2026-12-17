import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { btnPrimary, input } from '../styles/ui'
import { useUnread } from '../lib/unread'


type Status = 'new' | 'in_progress' | 'accepted' | 'rejected' | 'closed'
type Msg = { id: string; responder_id: string; message: string; created_at: string }
type Props = {
  enquiryId: string
  ownerId: string            // the dealer who created the enquiry
  userId: string             // the signed-in user
  status: Status
  viewer: 'dealer' | 'staff'
  onSent?: () => void        // called after this user sends a message
  onStatus?: (s: Status) => void // called when the enquiry status changes (live)
}

const time = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export default function EnquiryChat({ enquiryId, ownerId, userId, status, viewer, onSent, onStatus }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  const statusCb = useRef(onStatus)
  statusCb.current = onStatus
  const closed = status === 'closed'
  const { setActive } = useUnread()
  useEffect(() => { setActive(enquiryId); return () => setActive(null) }, [enquiryId, setActive])
  useEffect(() => {
    if (closed) { setMsgs([]); return }
    let off = false
    supabase.from('enquiry_responses').select('id, responder_id, message, created_at')
      .eq('enquiry_id', enquiryId).order('created_at')
      .then(({ data, error: err }) => {
        if (off) return
        if (err) setError(navigator.onLine ? 'Could not load the chat.' : "You're offline. Connect to the internet to see the chat.")
        else setMsgs((data ?? []) as Msg[])
      })

    // Live: new messages and the enquiry being closed
    const channel = supabase.channel(`enquiry-chat-${enquiryId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'enquiry_responses', filter: `enquiry_id=eq.${enquiryId}` },
        (payload) => setMsgs((cur) => (cur.some((m) => m.id === (payload.new as Msg).id) ? cur : [...cur, payload.new as Msg])))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'enquiries', filter: `id=eq.${enquiryId}` },
        (payload) => {
          const s = (payload.new as { status: Status }).status
          statusCb.current?.(s)
          if (s === 'closed') setMsgs([])
        })
      .subscribe()
    return () => { off = true; supabase.removeChannel(channel) }
  }, [enquiryId, closed])

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }) }, [msgs])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const message = text.trim()
    if (!message) return
    if (!navigator.onLine) return setError("You're offline. Connect to the internet to send messages.")
    setBusy(true); setError('')
    const { data, error: err } = await supabase.from('enquiry_responses')
      .insert({ enquiry_id: enquiryId, responder_id: userId, message })
      .select('id, responder_id, message, created_at').single()
    setBusy(false)
    if (err || !data) return setError('Could not send the message. The enquiry may have been closed.')
    setMsgs((cur) => (cur.some((m) => m.id === data.id) ? cur : [...cur, data as Msg]))
    setText(''); onSent?.()
  }

  if (closed) return <p className="rounded-md bg-[#e6ebed] p-3 text-sm text-[#4b5963]">This enquiry is closed. The chat was removed.</p>

  // My messages: the dealer's own when viewing as dealer, anyone else's (staff) when viewing as staff
  const mine = (m: Msg) => (viewer === 'dealer') === (m.responder_id === ownerId)
  const other = viewer === 'dealer' ? 'PartsBook' : 'Dealer'

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Chat</h3>
      <ul ref={list} aria-live="polite" className="max-h-80 min-h-24 space-y-2 overflow-y-auto rounded-md bg-[#F3F4F2] p-3">
        {msgs.length === 0 && !error && (
          <li className="text-sm text-[#4b5963]">{viewer === 'dealer' ? 'No messages yet. Write below to ask about this quote.' : 'No messages yet. Reply below.'}</li>
        )}
        {msgs.map((m) => (
          <li key={m.id} className={`flex ${mine(m) ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${mine(m) ? 'bg-[#2F4858] text-white' : 'bg-white'}`}>
              {!mine(m) && <p className="text-xs font-semibold text-[#4b5963]">{other}</p>}
              <p className="whitespace-pre-line break-words">{m.message}</p>
              <p className={`mt-1 text-[11px] ${mine(m) ? 'text-[#c9d0d3]' : 'text-[#4b5963]'}`}>{time(m.created_at)}</p>
            </div>
          </li>
        ))}
      </ul>

      <form onSubmit={send} className="flex gap-2">
        <input aria-label="Message" className={input} placeholder="Write a message" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className={`${btnPrimary} disabled:opacity-60`} disabled={busy || !text.trim()} aria-label="Send message"><Send size={18} aria-hidden /></button>
      </form>
      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
    </div>
  )
}