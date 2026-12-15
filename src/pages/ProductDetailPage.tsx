import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { price, products } from '../data/data'
import { useStore } from './Store'
import { btnGhost, btnPrimary } from '../styles/ui'

export default function ProductDetailPage() {
  const { sku } = useParams()
  const p = products.find((x) => x.sku === sku)
  const { dealer, add } = useStore()
  const [qty, setQty] = useState(1)
  if (!p) return <p className="p-4">Product not found. <Link className="underline" to="/products">Back to products</Link></p>

  const share = () => navigator.share?.({ title: p.name, url: location.href })

  return (
    <div className="space-y-4 p-4">
      <Link to="/products" className="inline-flex min-h-11 items-center text-sm underline">Back</Link>
      <div className="flex aspect-[4/3] items-center justify-center rounded-md bg-[#dfe4e6] text-[#4b5963]">Product image</div>
      <h1 className="text-xl font-bold">{p.name}</h1>
      <p className="text-2xl font-bold">{price(p.price)}</p>
      {dealer ? (
        <>
          <p className="text-sm text-[#4b5963]">SKU {p.sku} · {p.brand} · {p.category}</p>
          <table className="w-full text-sm"><caption className="sr-only">Specifications</caption>
            <tbody>
              <tr className="border-b"><th className="py-2 text-left font-medium">Brand</th><td>{p.brand}</td></tr>
              <tr className="border-b"><th className="py-2 text-left font-medium">Category</th><td>{p.category}</td></tr>
            </tbody>
          </table>
          <a className="inline-block min-h-11 underline" href="#">Datasheet (PDF)</a>
        </>
      ) : <p className="text-sm text-[#4b5963]">List price. Dealers can log in to see more details.</p>}
      <div className="flex items-center gap-2">
        <button className={btnGhost} aria-label="Decrease quantity" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
        <span className="w-8 text-center font-semibold">{qty}</span>
        <button className={btnGhost} aria-label="Increase quantity" onClick={() => setQty((q) => q + 1)}>+</button>
        <button className={`${btnPrimary} flex-1`} onClick={() => add(p.sku, qty)}>Add to enquiry</button>
        <button className={btnGhost} onClick={share}>Share</button>
      </div>
    </div>
  )
}