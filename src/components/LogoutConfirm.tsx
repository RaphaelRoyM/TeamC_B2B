import { useEffect } from 'react'
import { LogOut } from 'lucide-react'
import { btnGhost, btnPrimary } from '../styles/ui'

type Props = {
  onConfirm: () => void
  onCancel: () => void
}

export default function LogoutConfirm({ onConfirm, onCancel }: Props) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onCancel])

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" aria-hidden onClick={onCancel} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirm logout"
        className="fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center gap-3 mb-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fce9e8]">
            <LogOut size={20} className="text-[#b3261e]" aria-hidden />
          </div>
          <h2 className="text-lg font-bold text-[#2F4858]">Log out?</h2>
        </div>
        <p className="text-sm text-[#4b5963]">
          You'll be signed out and returned to the login page.
        </p>
        <div className="mt-5 flex gap-3 justify-end">
          <button onClick={onCancel} className={btnGhost}>
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-[#b3261e] px-4 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b3261e]"
          >
            Log out
          </button>
        </div>
      </div>
    </>
  )
}
