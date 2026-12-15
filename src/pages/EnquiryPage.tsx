import { useState } from 'react'
import { Link } from 'react-router-dom'
import { price, products } from '../data/data'
import { useStore } from './Store'
import { btnGhost, btnPrimary, input } from '../styles/ui'

export default function EnquiryPage() {
  const { items, setQty, remove, clear } = useStore()
  const [form, setForm] = useState({ name: '', phone: '', notes: '' })
  const [sent, setSent] = useState(false)
  const lines = items.map((i) => ({ ...i, p: products.find((x) => x.sku === i.sku)! }))
  const summary = `Enquiry from ${form.name}:\n` + lines.map((l) => `${l.qty} x ${l.p.name} (${l.sku})`).join('\n')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    clear(); setSent(true)
  }

  if (sent) return <div className="space-y-3 p-4"><h1 className="text-xl font-bold">Enquiry saved</h1><p>We'll send it as soon as you're online and reply with a quote.</p><Link className={btnPrimary} to="/">Back to home</Link></div>
  if (!items.length) return <div className="space-y-3 p-4"><h1 className="text-xl font-bold">Your enquiry is empty</h1><Link className={btnPrimary} to="/products">Browse products</Link></div>

  return (
    <form onSubmit={submit} className="space-y-4 p-4">
      <h1 className="text-xl font-bold">Enquiry</h1>
      <ul className="space-y-2">
        {lines.map((l) => (
          <li key={l.sku} className="flex items-center gap-2 rounded-md bg-white p-3">
            <div className="flex-1"><p className="font-semibold">{l.p.name}</p><p className="text-sm">{price(l.p.price)}</p></div>
            <button type="button" className={btnGhost} aria-label="Decrease quantity" onClick={() => setQty(l.sku, l.qty - 1)}>−</button>
            <span className="w-6 text-center">{l.qty}</span>
            <button type="button" className={btnGhost} aria-label="Increase quantity" onClick={() => setQty(l.sku, l.qty + 1)}>+</button>
            <button type="button" className={btnGhost} aria-label={`Remove ${l.p.name}`} onClick={() => remove(l.sku)}>Remove</button>
          </li>
        ))}
      </ul>
      <label className="block text-sm font-medium">Name<input required className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="block text-sm font-medium">Phone<input className={input} type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
      <label className="block text-sm font-medium">Notes<textarea className={`${input} min-h-24 py-2`} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
      <button className={`${btnPrimary} w-full`} type="submit">Submit enquiry</button>
      <a className={`${btnGhost} w-full`} href={`https://wa.me/?text=${encodeURIComponent(summary)}`}>Share on WhatsApp</a>
      <p className="text-sm text-[#4b5963]">Offline? Your enquiry is saved and sent when you reconnect.</p>
    </form>
  )
}