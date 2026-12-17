import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw } from 'lucide-react'

export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null

  return (
    <div
      role="status"
      className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 w-[calc(100%-2rem)] max-w-sm rounded-xl bg-[#2F4858] px-4 py-3 shadow-2xl md:bottom-6"
    >
      <p className="text-sm font-medium text-white">
        A new version of PartsBook is available.
      </p>
      <div className="mt-2 flex gap-2">
        <button
          onClick={() => updateServiceWorker(true)}
          className="flex items-center gap-2 rounded-md bg-[#F2B705] px-3 py-1.5 text-sm font-semibold text-[#1F2A33] hover:bg-[#d9a404]"
        >
          <RefreshCw size={14} aria-hidden />
          Update now
        </button>
        <button
          onClick={() => updateServiceWorker(false)}
          className="rounded-md px-3 py-1.5 text-sm text-white/70 hover:text-white"
        >
          Later
        </button>
      </div>
    </div>
  )
}
