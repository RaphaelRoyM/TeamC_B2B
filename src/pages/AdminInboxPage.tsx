import { useState } from 'react'
import { price, products } from '../data/data'
import type { Enquiry, Status } from '../data/types'
import { btnPrimary, input } from '../styles/ui'

const seed: Enquiry[] = [ 
  { id: 1, customer: 'Ravi K.', phone: '98xxxxxx01', notes: 'Need delivery quote', items: [{ sku: 'PT-2001', qty: 2 }, { sku: 'PT-2002', qty: 1 }], status: 'New', reply: '' },
  { id: 2, customer: 'Anil S.', phone: '98xxxxxx02', notes: '', items: [{ sku: 'HW-3001', qty: 10 }], status: 'Quoted', reply: 'Quote sent on call.' },
]
const statuses: Status[] = ['New', 'Quoted', 'Closed']

export default function AdminInboxPage() {
  const [rows, setRows] = useState(seed)
  const [filter, setFilter] = useState<Status | 'All'>('All')
  const [selId, setSelId] = useState(1)
  const visible = rows.filter((r) => filter === 'All' || r.status === filter)
  const sel = rows.find((r) => r.id === selId)
  const patch = (c: Partial<Enquiry>) => setRows((cur) => cur.map((r) => r.id === selId ? { ...r, ...c } : r))

  return (
    <div className="grid min-h-screen grid-cols-[minmax(240px,1fr)_2fr] bg-[#F3F4F2] text-[#1F2A33]">
      <aside className="border-r border-[#c9d0d3] bg-white p-3">
        <h1 className="mb-2 text-lg font-bold">Enquiries</h1>
        <select aria-label="Filter by status" className={`${input} mb-2`} value={filter} onChange={(e) => setFilter(e.target.value as Status | 'All')}>
          <option>All</option>{statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <ul>{visible.map((r) => (
          <li key={r.id}>
            <button onClick={() => setSelId(r.id)} aria-current={r.id === selId} className={`min-h-11 w-full rounded-md p-2 text-left ${r.id === selId ? 'bg-[#e6ebed]' : ''}`}>
              <span className="block font-semibold">{r.customer}</span>
              <span className="block text-sm text-[#4b5963]">{r.items.length} items · {r.status}</span>
            </button>
          </li>
        ))}</ul>
      </aside>
      <section className="space-y-3 p-6">
        {!sel ? <p>Select an enquiry to see its details.</p> : (<>
          <h2 className="text-xl font-bold">{sel.customer} <span className="text-base font-normal">{sel.phone}</span></h2>
          <ul className="rounded-md bg-white p-3">{sel.items.map((i) => { const p = products.find((x) => x.sku === i.sku)!; return <li key={i.sku} className="flex justify-between py-1"><span>{i.qty} × {p.name}</span><span>{price(p.price * i.qty)}</span></li> })}</ul>
          {sel.notes && <p>Notes: {sel.notes}</p>}
          <label className="block text-sm font-medium">Status
            <select className={input} value={sel.status} onChange={(e) => patch({ status: e.target.value as Status })}>{statuses.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
          <label className="block text-sm font-medium">Reply note
            <textarea className={`${input} min-h-24 py-2`} value={sel.reply} onChange={(e) => patch({ reply: e.target.value })} />
          </label>
          <button className={btnPrimary}>Save reply</button>
        </>)}
      </section>
    </div>
  )
}