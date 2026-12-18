import { useEffect, useRef, useState, useCallback } from 'react'
import {
  Download, FileUp, X, CheckCircle2, AlertCircle,
  Loader2, Trash2, ChevronDown, ChevronUp, ImagePlus,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { btnGhost, btnPrimary, input } from '../styles/ui'

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const MAX_FILES = 8

// ── Template ──────────────────────────────────────────────────────────────────

const HEADERS = [
  'sku', 'barcode', 'name', 'description', 'category', 'brand',
  'unit', 'price', 'stock', 'status',
  'spec_key_1', 'spec_value_1',
  'spec_key_2', 'spec_value_2',
  'spec_key_3', 'spec_value_3',
  'spec_key_4', 'spec_value_4',
  'spec_key_5', 'spec_value_5',
]

const EXAMPLE_ROWS = [
  [
    '# Example row (lines starting with # are ignored — delete this before uploading)',
    '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '',
  ],
  [
    '# DRILL003', '8901234500001', 'Cordless Drill Pro', 'Lightweight cordless drill with LED',
    'Power Tools', 'Bosch', 'Piece', '3500', '20', 'active',
    'Voltage', '18V', 'Power', '750W', 'Weight', '1.2kg', '', '', '', '',
  ],
]

function downloadTemplate() {
  const rows = [HEADERS, ...EXAMPLE_ROWS]
  const csv = rows.map((r) =>
    r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')
  ).join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'partsbook_products_template.csv'
  a.click()
  URL.revokeObjectURL(url)
}

// ── CSV parser ────────────────────────────────────────────────────────────────

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let cur = ''
  let inQuote = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') { cur += '"'; i++ }
      else inQuote = !inQuote
    } else if (ch === ',' && !inQuote) {
      result.push(cur.trim()); cur = ''
    } else { cur += ch }
  }
  result.push(cur.trim())
  return result
}

function parseCsv(text: string): string[][] {
  return text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#')).map(parseCsvLine)
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type CsvRow = {
  id: string           // local uuid for keying
  rowNum: number
  sku: string
  barcode: string
  name: string
  description: string
  category: string
  brand: string
  unit: string
  price: string        // kept as string so the user can edit freely
  stock: string
  status: string
  specs: { k: string; v: string }[]
  // images to upload before saving
  images: File[]
  // per-field errors
  fieldErrors: Record<string, string>
  // duplicate / db error shown after import attempt
  importError: string
  // state
  status_import: 'pending' | 'importing' | 'done' | 'error'
}

type CatOption = { id: string; name: string }
type BrandOption = { id: string; name: string }

// ── Validation (pure, no DB) ──────────────────────────────────────────────────

function validateFields(row: CsvRow, categories: CatOption[]): Record<string, string> {
  const errs: Record<string, string> = {}
  if (!row.sku || !/^[A-Z0-9][A-Z0-9._-]*$/.test(row.sku.trim().toUpperCase()))
    errs.sku = 'Letters, numbers, dots, dashes only'
  if (!row.name.trim()) errs.name = 'Required'
  if (!row.category.trim()) {
    errs.category = 'Required'
  } else {
    const found = categories.find(
      (c) => c.name.toLowerCase() === row.category.trim().toLowerCase()
    )
    if (!found) errs.category = 'Category not found in system'
  }
  const price = parseFloat(row.price)
  if (row.price === '' || isNaN(price) || price < 0) errs.price = 'Must be ≥ 0'
  const stock = parseInt(row.stock, 10)
  if (row.stock === '' || isNaN(stock) || stock < 0 || !Number.isInteger(stock))
    errs.stock = 'Must be a whole number ≥ 0'
  if (!['active', 'draft'].includes(row.status.trim().toLowerCase()))
    errs.status = 'Must be active or draft'
  return errs
}

// ── Props ─────────────────────────────────────────────────────────────────────

type Props = {
  onClose: () => void
  onImported: (count: number) => void
}

// ── Helpers ───────────────────────────────────────────────────────────────────

let _uid = 0
const uid = () => `row-${++_uid}`

function rawToRow(raw: Record<string, string>, rowNum: number): CsvRow {
  const specs: { k: string; v: string }[] = []
  for (let i = 1; i <= 5; i++) {
    const k = raw[`spec_key_${i}`]?.trim() ?? ''
    const v = raw[`spec_value_${i}`]?.trim() ?? ''
    specs.push({ k, v })
  }
  return {
    id: uid(),
    rowNum,
    sku: raw.sku?.trim().toUpperCase() ?? '',
    barcode: raw.barcode?.trim() ?? '',
    name: raw.name?.trim() ?? '',
    description: raw.description?.trim() ?? '',
    category: raw.category?.trim() ?? '',
    brand: raw.brand?.trim() ?? '',
    unit: raw.unit?.trim() || 'piece',
    price: raw.price?.trim() ?? '',
    stock: raw.stock?.trim() ?? '',
    status: raw.status?.trim().toLowerCase() || 'active',
    specs,
    images: [],
    fieldErrors: {},
    importError: '',
    status_import: 'pending',
  }
}

// ── Editable cell ─────────────────────────────────────────────────────────────

type DbOption = { id: string; name: string }

function Cell({
  value, error, onChange, type = 'text', options, dbOptions, disabled,
}: {
  value: string
  error?: string
  onChange: (v: string) => void
  type?: 'text' | 'number' | 'select' | 'db-select'
  options?: string[]
  dbOptions?: DbOption[]
  disabled?: boolean
}) {
  const base = `${input} h-8 min-h-0 py-0 px-2 text-xs ${error ? 'border-[#b3261e] bg-[#fff5f5]' : ''}`
  return (
    <div className="min-w-[80px]">
      {type === 'db-select' && dbOptions ? (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={base}
          disabled={disabled}
        >
          <option value="">— select —</option>
          {dbOptions.map((o) => (
            <option key={o.id} value={o.name}>{o.name}</option>
          ))}
        </select>
      ) : type === 'select' && options ? (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={base}
          disabled={disabled}
        >
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input
          type={type === 'number' ? 'number' : 'text'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={base}
          disabled={disabled}
        />
      )}
      {error && <p className="mt-0.5 text-[10px] text-[#b3261e] leading-tight">{error}</p>}
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

export default function CsvUploadPanel({ onClose, onImported }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<CsvRow[]>([])
  const [parseError, setParseError] = useState('')
  const [fileName, setFileName] = useState('')
  const [expandedSpecs, setExpandedSpecs] = useState<Set<string>>(new Set())
  const [importingAll, setImportingAll] = useState(false)
  const [doneCount, setDoneCount] = useState(0)

  const [categories, setCategories] = useState<CatOption[]>([])
  const [brands, setBrands] = useState<BrandOption[]>([])

  useEffect(() => {
    ;(async () => {
      const [c, b] = await Promise.all([
        supabase.from('categories').select('id, name'),
        supabase.from('brands').select('id, name'),
      ])
      setCategories(c.data ?? [])
      setBrands(b.data ?? [])
    })()
  }, [])

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  // Re-validate all rows when categories change (they load async)
  useEffect(() => {
    if (rows.length === 0 || categories.length === 0) return
    setRows((prev) => prev.map((r) =>
      r.status_import === 'done' ? r : { ...r, fieldErrors: validateFields(r, categories) }
    ))
  }, [categories])

  // ── File parse ──────────────────────────────────────────────────────────────

  const handleFile = (file: File) => {
    setParseError('')
    setRows([])
    setDoneCount(0)
    setFileName(file.name)
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      const lines = parseCsv(text)
      if (lines.length < 2) { setParseError('CSV is empty or has no data rows.'); return }
      const headers = lines[0].map((h) => h.toLowerCase().replace(/\s+/g, '_'))
      const parsed = lines.slice(1).map((cols, idx) => {
        const raw: Record<string, string> = {}
        headers.forEach((h, i) => { raw[h] = cols[i] ?? '' })
        const row = rawToRow(raw, idx + 2)
        row.fieldErrors = validateFields(row, categories)
        return row
      })
      setRows(parsed)
    }
    reader.readAsText(file)
  }

  // ── Row update ──────────────────────────────────────────────────────────────

  const updateRow = useCallback((id: string, patch: Partial<CsvRow>) => {
    setRows((prev) => prev.map((r) => {
      if (r.id !== id) return r
      const updated = { ...r, ...patch, importError: '' }
      updated.fieldErrors = validateFields(updated, categories)
      return updated
    }))
  }, [categories])

  const removeRow = (id: string) => setRows((prev) => prev.filter((r) => r.id !== id))

  const toggleSpecs = (id: string) =>
    setExpandedSpecs((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })

  // ── Import one row ──────────────────────────────────────────────────────────

  const importRow = async (row: CsvRow): Promise<'done' | 'error'> => {
    const cat = categories.find(
      (c) => c.name.toLowerCase() === row.category.trim().toLowerCase()
    )
    if (!cat) {
      setRows((p) => p.map((r) => r.id === row.id
        ? { ...r, importError: `Category "${row.category}" not found`, status_import: 'error' } : r))
      return 'error'
    }

    // Resolve / create brand
    let brandId: string | null = null
    if (row.brand.trim()) {
      const existing = brands.find((b) => b.name.toLowerCase() === row.brand.trim().toLowerCase())
      if (existing) {
        brandId = existing.id
      } else {
        const { data: nb } = await supabase
          .from('brands').insert({ name: row.brand.trim() }).select('id').single()
        if (nb) {
          brandId = nb.id
          setBrands((prev) => [...prev, { id: nb.id, name: row.brand.trim() }])
        }
      }
    }

    const specifications: Record<string, string> = {}
    row.specs.forEach(({ k, v }) => { if (k.trim() && v.trim()) specifications[k.trim()] = v.trim() })

    // Check for duplicate: same SKU OR same (name + specs) in DB
    const { data: existing } = await supabase
      .from('products')
      .select('id, sku, name, specifications')
      .or(`sku.eq.${row.sku.trim().toUpperCase()},name.eq.${row.name.trim()}`)
      .neq('status', 'deleted')

    if (existing && existing.length > 0) {
      const skuDup = existing.find(
        (p) => p.sku === row.sku.trim().toUpperCase()
      )
      if (skuDup) {
        setRows((p) => p.map((r) => r.id === row.id
          ? { ...r, importError: `SKU "${row.sku}" already exists`, status_import: 'error' } : r))
        return 'error'
      }
      const specStr = JSON.stringify(specifications)
      const nameDup = existing.find(
        (p) =>
          p.name.toLowerCase() === row.name.trim().toLowerCase() &&
          JSON.stringify(p.specifications) === specStr
      )
      if (nameDup) {
        setRows((p) => p.map((r) => r.id === row.id
          ? { ...r, importError: 'Product with same name and specifications already exists', status_import: 'error' } : r))
        return 'error'
      }
    }

    // Insert
    const { data: product, error: perr } = await supabase
      .from('products')
      .insert({
        sku: row.sku.trim().toUpperCase(),
        barcode: row.barcode.trim() || null,
        name: row.name.trim(),
        description: row.description.trim() || null,
        category_id: cat.id,
        brand_id: brandId,
        unit: row.unit.trim() || 'piece',
        actual_price: parseFloat(row.price),
        specifications,
        status: row.status.trim().toLowerCase(),
      })
      .select('id')
      .single()

    if (perr || !product) {
      const msg = perr?.code === '23505'
        ? 'SKU or barcode already exists in the database'
        : 'Could not save product'
      setRows((p) => p.map((r) => r.id === row.id
        ? { ...r, importError: msg, status_import: 'error' } : r))
      return 'error'
    }

    await supabase.from('inventory').insert({
      product_id: product.id,
      quantity_available: parseInt(row.stock, 10),
    })

    // Upload images if any were attached
    if (row.images.length > 0) {
      await Promise.all(row.images.map(async (file, i) => {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        const path = `${row.sku.trim().toUpperCase()}/${Date.now()}-${i}-${safeName}`
        const up = await supabase.storage
          .from('product-images')
          .upload(path, file, { contentType: file.type })
        if (up.error) return
        const url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
        await supabase.from('product_images').insert({
          product_id: product.id,
          image_url: url,
          sort_order: i,
        })
      }))
    }

    setRows((p) => p.map((r) => r.id === row.id
      ? { ...r, status_import: 'done', importError: '' } : r))
    return 'done'
  }

  // ── Import all valid rows ───────────────────────────────────────────────────

  const importAll = async () => {
    const toImport = rows.filter(
      (r) => Object.keys(r.fieldErrors).length === 0 && r.status_import === 'pending'
    )
    if (toImport.length === 0) return

    setImportingAll(true)

    // Mark all as importing
    setRows((p) => p.map((r) =>
      toImport.find((t) => t.id === r.id) ? { ...r, status_import: 'importing' } : r
    ))

    let count = 0
    for (const row of toImport) {
      const result = await importRow(row)
      if (result === 'done') count++
    }

    setDoneCount((p) => p + count)
    setImportingAll(false)
    if (count > 0) onImported(count)
  }

  // ── Derived counts ──────────────────────────────────────────────────────────

  const pendingValid = rows.filter(
    (r) => Object.keys(r.fieldErrors).length === 0 && r.status_import === 'pending'
  )
  const errorRows = rows.filter(
    (r) => Object.keys(r.fieldErrors).length > 0 || r.status_import === 'error'
  )
  const doneRows = rows.filter((r) => r.status_import === 'done')

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30" aria-hidden onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import products from CSV"
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-5xl flex-col bg-[#f5f7f8] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e6ebed] px-5 py-4">
          <h2 className="text-xl font-bold text-[#2F4858]">Import products via CSV</h2>
          <button type="button" onClick={onClose} aria-label="Close panel"
            className="rounded-md p-1 hover:bg-[#e6ebed] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F4858]">
            <X size={22} aria-hidden />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">

          {/* Step 1 — Template */}
          <section className="rounded-lg border border-[#e6ebed] bg-white p-4 space-y-2">
            <h3 className="text-sm font-semibold text-[#2F4858]">Step 1 — Download the template</h3>
            <p className="text-xs text-[#4b5963]">
              The template includes all column headers and a reference example row prefixed with #.
              Lines starting with # are ignored on upload — just fill in your data rows below the headers and upload.
            </p>
            <button type="button" onClick={downloadTemplate} className={`${btnGhost} mt-1`}>
              <Download size={16} aria-hidden className="mr-2" />Download CSV template
            </button>
          </section>

          {/* Step 2 — Upload */}
          <section className="rounded-lg border border-[#e6ebed] bg-white p-4 space-y-2">
            <h3 className="text-sm font-semibold text-[#2F4858]">Step 2 — Upload your CSV</h3>
            <p className="text-xs text-[#4b5963]">
              Category and brand can be selected from a dropdown after upload.
              New brands are created automatically if typed manually in the CSV.
            </p>
            <label className={`${btnGhost} mt-1 cursor-pointer focus-within:outline focus-within:outline-2`}>
              <FileUp size={16} aria-hidden className="mr-2" />
              {fileName || 'Choose CSV file'}
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = '' }}
              />
            </label>
            {parseError && <p role="alert" className="text-sm text-[#b3261e]">{parseError}</p>}
          </section>

          {/* Step 3 — Editable preview */}
          {rows.length > 0 && (
            <section className="space-y-3">
              {/* Summary badges */}
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-[#2F4858]">Step 3 — Review &amp; edit</h3>
                <span className="rounded-full bg-[#cfe3d6] px-2 py-0.5 text-xs font-medium text-[#1d4d2f]">
                  {pendingValid.length} ready
                </span>
                {errorRows.length > 0 && (
                  <span className="rounded-full bg-[#fce9e8] px-2 py-0.5 text-xs font-medium text-[#b3261e]">
                    {errorRows.length} need attention
                  </span>
                )}
                {doneRows.length > 0 && (
                  <span className="rounded-full bg-[#e6ebed] px-2 py-0.5 text-xs font-medium text-[#4b5963]">
                    {doneRows.length} imported
                  </span>
                )}
              </div>

              <p className="text-xs text-[#4b5963]">
                You can edit any cell directly. Rows highlighted in red have validation errors — fix them before importing.
                Click the trash icon to remove a row.
              </p>

              {/* Table */}
              <div className="overflow-x-auto rounded-lg border border-[#e6ebed] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#e6ebed] bg-[#f5f7f8] text-[#4b5963]">
                    <tr>
                      <th className="p-2 font-medium w-6">#</th>
                      <th className="p-2 font-medium min-w-[90px]">SKU *</th>
                      <th className="p-2 font-medium min-w-[90px]">Barcode</th>
                      <th className="p-2 font-medium min-w-[140px]">Name *</th>
                      <th className="p-2 font-medium min-w-[120px]">Description</th>
                      <th className="p-2 font-medium min-w-[110px]">Category *</th>
                      <th className="p-2 font-medium min-w-[90px]">Brand</th>
                      <th className="p-2 font-medium min-w-[70px]">Unit</th>
                      <th className="p-2 font-medium min-w-[80px]">Price *</th>
                      <th className="p-2 font-medium min-w-[70px]">Stock *</th>
                      <th className="p-2 font-medium min-w-[80px]">Status *</th>
                      <th className="p-2 font-medium min-w-[80px]">Specs</th>
                      <th className="p-2 font-medium min-w-[120px]">Images</th>
                      <th className="p-2 font-medium min-w-[120px]">Result</th>
                      <th className="p-2 font-medium w-8"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const hasFieldErr = Object.keys(r.fieldErrors).length > 0
                      const isDone = r.status_import === 'done'
                      const isImporting = r.status_import === 'importing'
                      const specsExpanded = expandedSpecs.has(r.id)
                      const filledSpecs = r.specs.filter((s) => s.k || s.v)

                      return (
                        <>
                          <tr
                            key={r.id}
                            className={`border-b border-[#e6ebed] align-top
                              ${isDone ? 'bg-[#f0faf4] opacity-70' : ''}
                              ${hasFieldErr || r.status_import === 'error' ? 'bg-[#fff8f8]' : ''}
                            `}
                          >
                            <td className="p-2 text-[#4b5963]">{r.rowNum}</td>

                            {/* SKU */}
                            <td className="p-2">
                              <Cell value={r.sku} error={r.fieldErrors.sku}
                                onChange={(v) => updateRow(r.id, { sku: v.toUpperCase() })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Barcode */}
                            <td className="p-2">
                              <Cell value={r.barcode}
                                onChange={(v) => updateRow(r.id, { barcode: v })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Name */}
                            <td className="p-2">
                              <Cell value={r.name} error={r.fieldErrors.name}
                                onChange={(v) => updateRow(r.id, { name: v })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Description */}
                            <td className="p-2">
                              <Cell value={r.description}
                                onChange={(v) => updateRow(r.id, { description: v })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Category */}
                            <td className="p-2">
                              <Cell value={r.category} error={r.fieldErrors.category}
                                type="db-select"
                                dbOptions={categories}
                                onChange={(v) => updateRow(r.id, { category: v })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Brand */}
                            <td className="p-2">
                              <Cell value={r.brand}
                                type="db-select"
                                dbOptions={[{ id: '__none__', name: '' }, ...brands]}
                                onChange={(v) => updateRow(r.id, { brand: v })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Unit */}
                            <td className="p-2">
                              <Cell value={r.unit}
                                onChange={(v) => updateRow(r.id, { unit: v })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Price */}
                            <td className="p-2">
                              <Cell value={r.price} type="number" error={r.fieldErrors.price}
                                onChange={(v) => updateRow(r.id, { price: v })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Stock */}
                            <td className="p-2">
                              <Cell value={r.stock} type="number" error={r.fieldErrors.stock}
                                onChange={(v) => updateRow(r.id, { stock: v })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Status */}
                            <td className="p-2">
                              <Cell value={r.status} type="select"
                                options={['active', 'draft']}
                                error={r.fieldErrors.status}
                                onChange={(v) => updateRow(r.id, { status: v })}
                                disabled={isDone || isImporting}
                              />
                            </td>

                            {/* Specs toggle */}
                            <td className="p-2">
                              <button
                                type="button"
                                onClick={() => toggleSpecs(r.id)}
                                className="flex items-center gap-1 text-[#2F4858] hover:underline"
                              >
                                {filledSpecs.length > 0 ? `${filledSpecs.length} spec${filledSpecs.length > 1 ? 's' : ''}` : 'None'}
                                {specsExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                              </button>
                            </td>

                            {/* Images */}
                            <td className="p-2">
                              {isDone ? (
                                <span className="text-xs text-[#4b5963]">
                                  {r.images.length > 0 ? `${r.images.length} uploaded` : '—'}
                                </span>
                              ) : (
                                <div className="space-y-1">
                                  {/* Thumbnails */}
                                  {r.images.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {r.images.map((file, fi) => {
                                        const url = URL.createObjectURL(file)
                                        return (
                                          <div key={fi} className="relative group">
                                            <img
                                              src={url}
                                              alt={file.name}
                                              className="size-10 rounded object-cover border border-[#e6ebed]"
                                              onLoad={() => URL.revokeObjectURL(url)}
                                            />
                                            <button
                                              type="button"
                                              aria-label={`Remove image ${fi + 1}`}
                                              onClick={() => {
                                                const updated = r.images.filter((_, j) => j !== fi)
                                                updateRow(r.id, { images: updated })
                                              }}
                                              className="absolute -top-1 -right-1 hidden group-hover:flex size-4 items-center justify-center rounded-full bg-[#b3261e] text-white"
                                            >
                                              <X size={8} aria-hidden />
                                            </button>
                                          </div>
                                        )
                                      })}
                                    </div>
                                  )}
                                  {/* Upload button */}
                                  {r.images.length < MAX_FILES && (
                                    <label className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[#2F4858] px-2 py-1 text-xs text-[#2F4858] hover:bg-[#e6ebed] transition-colors">
                                      <ImagePlus size={12} aria-hidden />
                                      {r.images.length === 0 ? 'Add photos' : 'More'}
                                      <input
                                        type="file"
                                        multiple
                                        accept="image/*"
                                        className="sr-only"
                                        disabled={isImporting}
                                        onChange={(e) => {
                                          const incoming = Array.from(e.target.files ?? [])
                                          const valid = incoming.filter(
                                            (f) => f.type.startsWith('image/') && f.size <= MAX_IMAGE_SIZE
                                          )
                                          const room = MAX_FILES - r.images.length
                                          const updated = [...r.images, ...valid.slice(0, room)]
                                          updateRow(r.id, { images: updated })
                                          e.target.value = ''
                                        }}
                                      />
                                    </label>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* Result */}
                            <td className="p-2">
                              {isDone ? (
                                <span className="flex items-center gap-1 text-[#1d4d2f]">
                                  <CheckCircle2 size={13} aria-hidden />Imported
                                </span>
                              ) : isImporting ? (
                                <span className="flex items-center gap-1 text-[#4b5963]">
                                  <Loader2 size={13} className="animate-spin" aria-hidden />Importing…
                                </span>
                              ) : r.importError ? (
                                <span className="flex items-start gap-1 text-[#b3261e]">
                                  <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden />
                                  <span>{r.importError}</span>
                                </span>
                              ) : hasFieldErr ? (
                                <span className="flex items-center gap-1 text-[#b3261e]">
                                  <AlertCircle size={13} aria-hidden />Fix errors
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-[#1d4d2f]">
                                  <CheckCircle2 size={13} aria-hidden />Ready
                                </span>
                              )}
                            </td>

                            {/* Remove */}
                            <td className="p-2">
                              {!isDone && (
                                <button
                                  type="button"
                                  onClick={() => removeRow(r.id)}
                                  aria-label={`Remove row ${r.rowNum}`}
                                  className="rounded p-1 text-[#b3261e] hover:bg-[#fce9e8]"
                                >
                                  <Trash2 size={14} aria-hidden />
                                </button>
                              )}
                            </td>
                          </tr>

                          {/* Specs expanded row */}
                          {specsExpanded && (
                            <tr key={`${r.id}-specs`} className="border-b border-[#e6ebed] bg-[#fafbfc]">
                              <td colSpan={15} className="px-4 pb-3 pt-1">
                                <p className="mb-1 text-[10px] font-semibold text-[#4b5963] uppercase tracking-wide">
                                  Specifications
                                </p>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                                  {r.specs.map((s, si) => (
                                    <div key={si} className="flex gap-1">
                                      <input
                                        placeholder={`Key ${si + 1}`}
                                        value={s.k}
                                        onChange={(e) => {
                                          const updated = r.specs.map((x, j) =>
                                            j === si ? { ...x, k: e.target.value } : x)
                                          updateRow(r.id, { specs: updated })
                                        }}
                                        className={`${input} h-7 min-h-0 py-0 px-2 text-xs flex-1`}
                                        disabled={isDone}
                                      />
                                      <input
                                        placeholder={`Value ${si + 1}`}
                                        value={s.v}
                                        onChange={(e) => {
                                          const updated = r.specs.map((x, j) =>
                                            j === si ? { ...x, v: e.target.value } : x)
                                          updateRow(r.id, { specs: updated })
                                        }}
                                        className={`${input} h-7 min-h-0 py-0 px-2 text-xs flex-1`}
                                        disabled={isDone}
                                      />
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[#e6ebed] px-5 py-4 flex items-center justify-between gap-3">
          <p className="text-xs text-[#4b5963]">
            {rows.length === 0
              ? 'Upload a CSV file to preview and edit rows.'
              : pendingValid.length > 0
              ? `${pendingValid.length} row(s) ready to import. ${errorRows.length > 0 ? `${errorRows.length} need fixing.` : ''}`
              : doneRows.length > 0 && pendingValid.length === 0
              ? `All done — ${doneCount} product(s) imported.`
              : 'Fix all errors before importing.'}
          </p>
          <button
            type="button"
            disabled={pendingValid.length === 0 || importingAll}
            onClick={importAll}
            className={`${btnPrimary} disabled:opacity-60 flex items-center gap-2 shrink-0`}
          >
            {importingAll && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {importingAll
              ? 'Importing…'
              : `Import ${pendingValid.length > 0 ? pendingValid.length : ''} products`}
          </button>
        </div>
      </div>
    </>
  )
}


