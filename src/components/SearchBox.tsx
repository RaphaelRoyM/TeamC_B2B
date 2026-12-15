import { input, btnGhost } from '../styles/ui'

type Props = { value: string; onChange: (v: string) => void; onSubmit?: () => void }

export default function SearchBox({ value, onChange, onSubmit }: Props) {
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onSubmit?.() }}>
      <input className={input} type="search" placeholder="Search name or SKU" aria-label="Search products" value={value} onChange={(e) => onChange(e.target.value)} />

      <button type="button" className={btnGhost} aria-label="Scan barcode or QR code">Scan</button>
    </form>
  )
}