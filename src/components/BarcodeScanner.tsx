import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader, NotFoundException } from '@zxing/library'
import { X, Camera, CameraOff, RefreshCw } from 'lucide-react'

type Props = {
  onScanned: (value: string) => void
  onClose: () => void
}

export default function BarcodeScanner({ onScanned, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const readerRef = useRef<BrowserMultiFormatReader | null>(null)
  const [error, setError] = useState('')
  const [scanning, setScanning] = useState(false)
  // null = not yet known, true = has multiple cameras (show flip button)
  const [hasMultiple, setHasMultiple] = useState(false)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')

  const startScanner = (facing: 'environment' | 'user') => {
    if (!videoRef.current) return

    // Reset any previous reader
    readerRef.current?.reset()

    const reader = new BrowserMultiFormatReader()
    readerRef.current = reader
    setScanning(false)
    setError('')

    const constraints: MediaStreamConstraints = {
      video: { facingMode: { ideal: facing } },
      audio: false,
    }

    reader
      .decodeFromConstraints(constraints, videoRef.current, (result, err) => {
        if (result) {
          const value = result.getText()
          reader.reset()
          setScanning(false)
          onScanned(value)
          return
        }
        if (err && !(err instanceof NotFoundException)) {
          // NotFoundException fires constantly while no barcode is in frame — ignore it.
          // Any other error (NotAllowedError, NotFoundError, etc.) is real.
          console.warn('Scanner error:', err)
        }
      })
      .then(() => {
        setScanning(true)
        // After stream is live, check how many video inputs the device has
        // so we can show the flip button only when it makes sense.
        navigator.mediaDevices?.enumerateDevices().then((devs) => {
          const cams = devs.filter((d) => d.kind === 'videoinput')
          setHasMultiple(cams.length > 1)
        })
      })
      .catch((err: unknown) => {
        const name = err instanceof Error ? err.name : ''
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setError('Camera access was denied. Please allow camera permission in your browser settings and try again.')
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setError('No camera found on this device.')
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setError('Camera is in use by another app. Close it and try again.')
        } else {
          setError('Could not start the camera. Check permissions and try again.')
        }
      })
  }

  // Start on mount
  useEffect(() => {
    startScanner('environment')
    return () => { readerRef.current?.reset() }
  }, [])

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  const flipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment'
    setFacingMode(next)
    startScanner(next)
  }

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/60" aria-hidden onClick={onClose} />

      {/* Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Scan barcode"
        className="fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl bg-[#1F2A33] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2 text-white">
            <Camera size={18} aria-hidden />
            <span className="text-sm font-semibold">Scan barcode</span>
          </div>
          <div className="flex items-center gap-1">
            {hasMultiple && (
              <button
                onClick={flipCamera}
                aria-label="Flip camera"
                title="Flip camera"
                className="rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <RefreshCw size={18} aria-hidden />
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close scanner"
              className="rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X size={20} aria-hidden />
            </button>
          </div>
        </div>

        {/* Camera view */}
        <div className="relative bg-black">
          <video
            ref={videoRef}
            className="w-full"
            style={{ height: 280, objectFit: 'cover' }}
            autoPlay
            muted
            playsInline
          />

          {/* Scan guide overlay */}
          {scanning && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="absolute inset-0 bg-black/40" />
              <div className="relative h-28 w-72 rounded-md border-2 border-[#F2B705] bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]">
                <span className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl border-l-4 border-t-4 border-[#F2B705]" />
                <span className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr border-r-4 border-t-4 border-[#F2B705]" />
                <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl border-b-4 border-l-4 border-[#F2B705]" />
                <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br border-b-4 border-r-4 border-[#F2B705]" />
                <div className="scan-line absolute left-1 right-1 h-0.5 rounded bg-[#F2B705]/80" />
              </div>
            </div>
          )}

          {!scanning && !error && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60">
              <CameraOff size={40} className="text-white/40" />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 space-y-2">
          {error ? (
            <div className="space-y-2">
              <p className="text-sm text-red-400">{error}</p>
              <button
                onClick={() => startScanner(facingMode)}
                className="inline-flex items-center gap-2 rounded-md border border-white/20 px-3 py-1.5 text-xs text-white hover:bg-white/10"
              >
                <RefreshCw size={13} aria-hidden />
                Try again
              </button>
            </div>
          ) : scanning ? (
            <p className="text-center text-xs text-white/60">
              Point the camera at a barcode
            </p>
          ) : (
            <p className="text-center text-xs text-white/60">Starting camera…</p>
          )}
        </div>
      </div>

      <style>{`
        .scan-line {
          animation: scan 1.8s ease-in-out infinite;
        }
        @keyframes scan {
          0%   { top: 8px; opacity: 1; }
          50%  { top: calc(100% - 8px); opacity: 1; }
          100% { top: 8px; opacity: 1; }
        }
      `}</style>
    </>
  )
}
