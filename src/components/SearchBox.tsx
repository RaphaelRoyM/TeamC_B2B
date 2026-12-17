import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ScanLine, Search } from 'lucide-react'
import { input } from '../styles/ui'
import BarcodeScanner from './BarcodeScanner'

type Props = { value: string; onChange: (v: string) => void; onSubmit?: (value: string) => void }

const iconBtn = 'absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-[#2F4858] hover:bg-[#e6ebed] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F4858]'

export default function SearchBox({ value, onChange, onSubmit }: Props) {
  const [scanning, setScanning] = useState(false)

  return (
    <>
      <form role="search" className="relative" onSubmit={(e) => { e.preventDefault(); onSubmit?.(value) }}>
        <button type="button" className={`${iconBtn} left-1`} aria-label="Scan barcode or QR code" onClick={() => setScanning(true)}>
          <ScanLine size={22} aria-hidden />
        </button>
        <input className={`${input} pl-12 pr-12`} type="search" placeholder="Search name or SKU" aria-label="Search products" value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="submit" className={`${iconBtn} right-1`} aria-label="Search">
          <Search size={20} aria-hidden />
        </button>
      </form>

      {scanning &&
        createPortal(
          <BarcodeScanner
            onClose={() => setScanning(false)}
            onScanned={(code) => {
              setScanning(false)
              onChange(code)
              onSubmit?.(code)
            }}
          />,
          document.body,
        )}
    </>
  )
}