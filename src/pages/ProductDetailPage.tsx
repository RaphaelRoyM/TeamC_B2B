import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { MessageCircle, Share2 } from 'lucide-react'
import ImageCarousel from '../components/ImageCarousel'
import { useStore } from './Store'
import { useAuth } from '../lib/auth'
import { inr, stockInfo, useCatalogue } from '../lib/Catalogue'
import { productImages } from '../data/images'
import { btnGhost, btnPrimary } from '../styles/ui'

export default function ProductDetailPage() {
  const { sku } = useParams()
  const { products, loading } = useCatalogue()
  const { add } = useStore()
  const { role, approvedDealer } = useAuth()
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)
  const [copied, setCopied] = useState(false)
  const p = products.find((x) => x.sku === sku)
  const signedIn = role !== 'guest'

  if (!p) return <p className="p-4">{loading ? 'Loading…' : <>Product not found. <Link className="underline" to="/products">Back to products</Link></>}</p>

  const stock = stockInfo(p.stock)
  const url = window.location.href
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: p.name, url })
      else { await navigator.clipboard.writeText(url); setCopied(true) }
    } catch { /* share cancelled */ }
  }
  const specs = Object.entries(p.specs)

  return (
    <div className="space-y-4 p-4 md:grid md:grid-cols-2 md:gap-8 md:space-y-0 md:p-8">
      <div className="space-y-2">
        <Link to="/products" className="inline-flex min-h-11 items-center text-sm underline">Back</Link>
        <ImageCarousel images={p.images.length ? p.images : [productImages(p.sku)[0]]} alt={p.name} />
      </div>

      <div className="space-y-4">
        <h1 className="text-xl font-bold md:mt-12">{p.name}</h1>
        {signedIn && <p className="text-sm text-[#4b5963]">SKU {p.sku}{p.brand && ` · ${p.brand}`}{p.category && ` · ${p.category}`}</p>}

        {approvedDealer && p.dealerPrice != null ? (
          <p><span className="text-2xl font-bold">{inr(p.dealerPrice)}</span> <span className="text-sm text-[#4b5963]">your price</span> <span className="ml-2 text-[#4b5963] line-through">{inr(p.price)}</span></p>
        ) : <p className="text-2xl font-bold">{inr(p.price)}</p>}

        {signedIn ? (
          <>
            <p className={`font-medium ${stock.cls}`}>{stock.text}{p.stock > 5 && <span className="font-normal text-[#4b5963]"> · {p.stock} {p.unit} available</span>}</p>
            {p.description && <p>{p.description}</p>}
            {specs.length > 0 && (
              <table className="w-full text-sm"><caption className="sr-only">Specifications</caption>
                <tbody>{specs.map(([k, v]) => <tr key={k} className="border-b"><th className="py-2 text-left font-medium">{k}</th><td>{v}</td></tr>)}</tbody>
              </table>
            )}
            {p.datasheetUrl && <a className="inline-block min-h-11 underline" href={p.datasheetUrl} target="_blank" rel="noreferrer">Download datasheet (PDF)</a>}
          </>
        ) : <p className="text-sm text-[#4b5963]">List price. <Link to="/login" className="underline">Sign in as a dealer</Link> to see stock, specifications and your price.</p>}

        {signedIn && (
          <>
        <div className="flex items-center gap-2">
          <button className={btnGhost} aria-label="Decrease quantity" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
          <span className="w-8 text-center font-semibold" aria-live="polite">{qty}</span>
          <button className={btnGhost} aria-label="Increase quantity" onClick={() => setQty((q) => q + 1)}>+</button>
          <button className={`${btnPrimary} flex-1`} onClick={() => { add(p.sku, qty); setAdded(true) }}>Add to enquiry</button>
        </div>
        {added && <p role="status" className="text-sm text-[#1d4d2f]">Added. <Link to="/enquiry" className="underline">View enquiry</Link></p>}
          </>
        )}

        <div className="flex gap-2">
          <button className={btnGhost} onClick={share}><Share2 size={18} aria-hidden className="mr-2" />{copied ? 'Link copied' : 'Share'}</button>
          <a className={btnGhost} href={`https://wa.me/?text=${encodeURIComponent(`${p.name} ${url}`)}`} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden className="mr-2" />WhatsApp</a>
        </div>
      </div>
    </div>
  )
}