type Kind = 'sent' | 'queued' | 'accepted' | 'rejected'

const look: Record<Kind, { color: string; bg: string; text: string }> = {
  sent:     { color: '#1d4d2f', bg: '#cfe3d6', text: 'Enquiry submitted' },
  queued:   { color: '#856404', bg: '#fff3cd', text: 'Saved offline' },
  accepted: { color: '#1d4d2f', bg: '#cfe3d6', text: 'Enquiry accepted' },
  rejected: { color: '#8a1c14', bg: '#f3d4d1', text: 'Enquiry rejected' },
}

/** Render once per page: keyframes used by StatusAnim and the status badge pop. */
export function AnimStyles() {
  return (
    <style>{`
      @keyframes pb-pop { 0% { transform: scale(.4); opacity: 0 } 70% { transform: scale(1.12); opacity: 1 } 100% { transform: scale(1) } }
      @keyframes pb-draw { to { stroke-dashoffset: 0 } }
      @keyframes pb-ring { 0% { transform: scale(1); opacity: .5 } 100% { transform: scale(1.8); opacity: 0 } }
      @keyframes pb-shake { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-6px) } 40% { transform: translateX(6px) } 60% { transform: translateX(-4px) } 80% { transform: translateX(4px) } }
      @keyframes pb-rise { from { transform: translateY(6px); opacity: 0 } to { transform: none; opacity: 1 } }
      .pb-pop { animation: pb-pop .5s ease-out both }
      .pb-badge { animation: pb-pop .45s ease-out both }
      .pb-shake { animation: pb-shake .5s .35s ease-in-out both }
      .pb-draw { stroke-dasharray: 40; stroke-dashoffset: 40; animation: pb-draw .45s .3s ease-out forwards }
      .pb-draw-circle { stroke-dasharray: 152; stroke-dashoffset: 152; animation: pb-draw .6s ease-out forwards }
      .pb-ring { animation: pb-ring .9s .2s ease-out 1 both }
      .pb-rise { animation: pb-rise .4s .5s ease-out both }
      @media (prefers-reduced-motion: reduce) {
        .pb-pop,.pb-badge,.pb-shake,.pb-ring,.pb-rise { animation: none }
        .pb-draw,.pb-draw-circle { animation: none; stroke-dashoffset: 0 }
      }
    `}</style>
  )
}

/** Animated check (sent / queued / accepted) or cross (rejected) with a label. */
export default function StatusAnim({ kind }: { kind: Kind }) {
  const { color, bg, text } = look[kind]
  const bad = kind === 'rejected'
  return (
    <div role="status" className="flex flex-col items-center gap-2 py-2">
      <div className={`relative h-16 w-16 ${bad ? 'pb-shake' : 'pb-pop'}`}>
        <span className="pb-ring absolute inset-0 rounded-full" style={{ background: color }} aria-hidden />
        <svg viewBox="0 0 52 52" className="relative h-16 w-16 rounded-full" style={{ background: bg }} aria-hidden>
          <circle className="pb-draw-circle" cx="26" cy="26" r="24" fill="none" stroke={color} strokeWidth="2.5" />
          {bad
            ? <path className="pb-draw" d="M18 18 L34 34 M34 18 L18 34" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
            : <path className="pb-draw" d="M15 27 L23 35 L38 18" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      </div>
      <p className="pb-rise font-semibold" style={{ color }}>{text}</p>
    </div>
  )
}
