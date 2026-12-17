import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ClipboardList, Minus, Plus, Share2 } from 'lucide-react'
import ProductGallery from '../components/ProductGallery'
import { useStore } from './Store'
import { useAuth } from '../lib/auth'
import { inr, stockInfo, useCatalogue } from '../lib/Catalogue'
import { productImages } from '../data/images'
import { btnPrimary } from '../styles/ui'

const stepBtn = 'flex size-11 items-center justify-center text-[#2F4858] hover:bg-[#e6ebed] active:bg-[#dfe4e6] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#2F4858]'

export default function ProductDetailPage() {
  const { sku } = useParams()
  const { products, loading } = useCatalogue()
  const { add } = useStore()
  const { role, approvedDealer } = useAuth()
  const [qtyText, setQtyText] = useState('1') 
  const [added, setAdded] = useState(false)
  const [copied, setCopied] = useState(false)
  const p = products.find((x) => x.sku === sku)
  const signedIn = role !== 'guest'
  const qty = Math.max(1, parseInt(qtyText, 10) || 1)

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(t)
  }, [copied])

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
  const step = (d: number) => { setQtyText(String(Math.min(9999, Math.max(1, qty + d)))); setAdded(false) }

  const shareButton = (
    <div className="flex items-center gap-2">
      {copied && <span role="status" className="rounded-full bg-[#1F2A33] px-3 py-1 text-xs font-medium text-white">Link copied</span>}
      <button
        type="button"
        onClick={share}
        aria-label="Share this product"
        className="flex size-11 items-center justify-center rounded-full bg-white/90 text-[#2F4858] shadow-md hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F4858]"
      >
        <Share2 size={20} aria-hidden />
      </button>
    </div>
  )

  return (
    <div className="space-y-4 p-4 md:grid md:grid-cols-2 md:gap-8 md:space-y-0 md:p-8">
      <div className="space-y-2">
        <ProductGallery key={p.sku} images={p.images.length ? p.images : productImages(p.sku)} alt={p.name} overlay={shareButton} />
      </div>

      <div className="space-y-4">
        <h1 className="text-xl font-bold md:mt-12">{p.name}</h1>
        {signedIn && <p className="text-sm text-[#4b5963]">SKU {p.sku}{p.brand && ` · ${p.brand}`}{p.category && ` · ${p.category}`}</p>}

        {approvedDealer && p.dealerPrice != null && p.dealerPrice < p.price ? (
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

            <div className="flex flex-wrap items-center gap-3">
              {/* One joined control: minus, typed number, plus */}
              <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#9aa5ab] bg-white" role="group" aria-label="Quantity">
                <button type="button" className={stepBtn} aria-label="Decrease quantity" onClick={() => step(-1)}><Minus size={18} aria-hidden /></button>
                <input
                  aria-label="Quantity"
                  className="h-11 w-16 border-x border-[#9aa5ab] bg-white text-center text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#2F4858]"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={qtyText}
                  onChange={(e) => { setQtyText(e.target.value.replace(/\D/g, '').slice(0, 4)); setAdded(false) }}
                  onBlur={() => setQtyText(String(qty))} 
                />
                <button type="button" className={stepBtn} aria-label="Increase quantity" onClick={() => step(1)}><Plus size={18} aria-hidden /></button>
              </div>

              <button type="button" className={`${btnPrimary} min-h-12 min-w-40 flex-1 gap-2 whitespace-nowrap text-base shadow-sm`} onClick={() => { add(p.sku, qty); setAdded(true) }}>
                <ClipboardList size={20} aria-hidden />Add to enquiry
              </button>
            </div>
            {added && <p role="status" className="text-sm text-[#1d4d2f]">Added {qty} to your enquiry. <Link to="/enquiry" className="font-semibold underline">View enquiry</Link></p>}
          </>
        ) : <p className="text-sm text-[#4b5963]">List price. <Link to="/login" className="underline">Sign in as a dealer</Link> to see stock, specifications and your price.</p>}
      </div>
    </div>
  )
}