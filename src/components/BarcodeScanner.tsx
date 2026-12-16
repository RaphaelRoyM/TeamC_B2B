import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader, NotFoundException } from '@zxing/library'
import { X, Camera, CameraOff } from 'lucide-react'

type Props = {
  onScanned: (value: string) => void
  onClose: () => void
}

export default function BarcodeScanner({ onScanned, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const readerRef = useRef<BrowserMultiFormatReader | null>(null)
  const [error, setError] = useState('')
  const [scanning, setScanning] = useState(false)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceId, setDeviceId] = useState<string>('')

  // Initialise reader and list cameras
  useEffect(() => {
    const reader = new BrowserMultiFormatReader()
    readerRef.current = reader

    reader.listVideoInputDevices().then((devs) => {
      if (devs.length === 0) {
        setError('No camera found on this device.')
        return
      }
      setDevices(devs)
      // Prefer rear camera on mobile
      const rear = devs.find((d) => /back|rear|environment/i.test(d.label))
      setDeviceId(rear?.deviceId ?? devs[0].deviceId)
    }).catch(() => setError('Could not access camera. Check browser permissions.'))

    return () => { reader.reset() }
  }, [])

  // Start scanning whenever deviceId is set
  useEffect(() => {
    if (!deviceId || !videoRef.current) return
    const reader = readerRef.current
    if (!reader) return

    setScanning(true)
    setError('')

    reader.decodeFromVideoDevice(deviceId, videoRef.current, (result, err) => {
      if (result) {
        const value = result.getText()
        reader.reset()
        setScanning(false)
        onScanned(value)
      }
      if (err && !(err instanceof NotFoundException)) {
        // NotFoundException is thrown continuously while no barcode is in frame — ignore it
        console.warn('Scanner error:', err)
      }
    }).catch(() => setError('Could not start the camera. Check permissions and try again.'))

    return () => { reader.reset(); setScanning(false) }
  }, [deviceId])

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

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
          <button
            onClick={onClose}
            aria-label="Close scanner"
            className="rounded-md p-1 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X size={20} aria-hidden />
          </button>
        </div>

        {/* Camera view */}
        <div className="relative bg-black">
          <video
            ref={videoRef}
            className="w-full"
            style={{ height: 280, objectFit: 'cover', transform: 'scaleX(-1)' }}
            autoPlay
            muted
            playsInline
          />

          {/* Scan guide overlay */}
          {scanning && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              {/* Dimmed corners */}
              <div className="absolute inset-0 bg-black/40" />
              {/* Clear scan window */}
              <div className="relative h-28 w-72 rounded-md border-2 border-[#F2B705] bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]">
                {/* Corner accents */}
                <span className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl border-l-4 border-t-4 border-[#F2B705]" />
                <span className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr border-r-4 border-t-4 border-[#F2B705]" />
                <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl border-b-4 border-l-4 border-[#F2B705]" />
                <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br border-b-4 border-r-4 border-[#F2B705]" />
                {/* Scan line animation */}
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
          {error && <p className="text-sm text-red-400">{error}</p>}

          {!error && scanning && (
            <p className="text-center text-xs text-white/60">
              Point the camera at a barcode
            </p>
          )}

          {/* Camera selector — shown only if multiple cameras */}
          {devices.length > 1 && (
            <select
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              className="w-full rounded-md border border-white/20 bg-white/10 px-3 py-2 text-sm text-white focus:outline-none"
            >
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId} className="bg-[#1F2A33]">
                  {d.label || `Camera ${devices.indexOf(d) + 1}`}
                </option>
              ))}
            </select>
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
