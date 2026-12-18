import { useEffect, useRef } from 'react'
import { btnGhost, btnPrimary } from '../styles/ui'

type Props = {
  open: boolean
  title: string
  message?: string
  confirmLabel?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', busy = false, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onCancel])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 md:items-center" onClick={() => !busy && onCancel()}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={message ? 'confirm-msg' : undefined}
        className="w-full max-w-sm space-y-4 rounded-md bg-white p-5 text-[#1F2A33]" onClick={(e) => e.stopPropagation()}>
        <h2 id="confirm-title" className="text-lg font-bold text-[#2F4858]">{title}</h2>
        {message && <p id="confirm-msg" className="text-sm text-[#4b5963]">{message}</p>}
        <div className="flex gap-2">
          <button ref={cancelRef} type="button" className={`${btnGhost} flex-1`} disabled={busy} onClick={onCancel}>Cancel</button>
          <button type="button" className={`${btnPrimary} flex-1 disabled:opacity-60`} disabled={busy} onClick={onConfirm}>
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}