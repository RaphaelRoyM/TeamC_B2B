import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ImagePlus, Plus, ScanLine, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { btnGhost, btnPrimary, input } from '../styles/ui'
import BarcodeScanner from '../components/BarcodeScanner'

const NEW = '__new__'
const MAX_IMAGE = 5 * 1024 * 1024
const MAX_FILES = 8

type Option = { id: string; name: string; parent_id?: string | null }

// Existing image row from the DB (edit mode)
type ExistingImage = { id: string; image_url: string; sort_order: number }

const empty = {
  sku: '', barcode: '', name: '', description: '', category_id: '',
  brand_id: '', new_brand: '', unit: 'piece', price: '', stock: '0',
  status: 'active',
}

const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block text-sm font-medium">{label}
    <div className="mt-1">{children}</div>
    {hint && <span className="mt-1 block text-xs font-normal text-[#4b5963]">{hint}</span>}
  </label>
)

export type EditProductData = {
  id: string
  sku: string
  barcode?: string | null
  name: string
  description?: string | null
  category_id: string
  brand_id?: string | null
  unit: string
  actual_price: number
  stock: number
  status: string
  specifications: Record<string, string>
  product_images: ExistingImage[]
}

type Props = {
  onClose: () => void
  onAdded: (name: string, warning?: string) => void
  editProduct?: EditProductData | null
}

export default function AddProductPanel({ onClose, onAdded, editProduct }: Props) {
  const isEdit = !!editProduct

  const [f, setF] = useState(empty)
  const [specs, setSpecs] = useState([{ k: '', v: '' }])
  const [files, setFiles] = useState<File[]>([])                     // new files to upload
  const [existingImages, setExistingImages] = useState<ExistingImage[]>([])  // existing DB images
  const [removedImageIds, setRemovedImageIds] = useState<string[]>() // existing images marked for removal
  const [categories, setCategories] = useState<Option[]>([])
  const [brands, setBrands] = useState<Option[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false)
  const [previews, setPreviews] = useState<string[]>([])

  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setF(prev => ({ ...prev, [k]: e.target.value }))

  // Pre-fill form when editing
  useEffect(() => {
    if (editProduct) {
      setF({
        sku: editProduct.sku,
        barcode: editProduct.barcode ?? '',
        name: editProduct.name,
        description: editProduct.description ?? '',
        category_id: editProduct.category_id,
        brand_id: editProduct.brand_id ?? '',
        new_brand: '',
        unit: editProduct.unit,
        price: String(editProduct.actual_price),
        stock: String(editProduct.stock),
        status: editProduct.status,
      })
      const specEntries = Object.entries(editProduct.specifications ?? {})
      setSpecs(specEntries.length > 0 ? specEntries.map(([k, v]) => ({ k, v: String(v ?? '') })) : [{ k: '', v: '' }])
      const sorted = [...(editProduct.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)
      setExistingImages(sorted)
      setRemovedImageIds([])
      setFiles([])
    } else {
      setF(empty)
      setSpecs([{ k: '', v: '' }])
      setExistingImages([])
      setRemovedImageIds([])
      setFiles([])
    }
  }, [editProduct])

  // Object URLs for new file previews
  useEffect(() => {
    const urls = files.map((x) => URL.createObjectURL(x))
    setPreviews(urls)
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [files])

  // Load categories and brands
  useEffect(() => {
    ;(async () => {
      const [c, b] = await Promise.all([
        supabase.from('categories').select('id, name, parent_id').order('name'),
        supabase.from('brands').select('id, name').order('name'),
      ])
      if (c.error || b.error) return setError('Could not load categories and brands. Check your connection and reload.')
      setCategories(c.data ?? [])
      setBrands(b.data ?? [])
    })()
  }, [])

  const categoryLabel = (c: Option) => {
    const parent = categories.find((p) => p.id === c.parent_id)
    return parent ? `${parent.name} › ${c.name}` : c.name
  }

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const incoming = Array.from(list)
    const images = incoming.filter((x) => x.type.startsWith('image/'))
    const sized = images.filter((x) => x.size <= MAX_IMAGE)
    const fresh = sized.filter((x) => !files.some((o) => o.name === x.name && o.size === x.size && o.lastModified === x.lastModified))
    const totalExisting = existingImages.length - (removedImageIds?.length ?? 0)
    const room = MAX_FILES - files.length - totalExisting
    setFiles([...files, ...fresh.slice(0, room)])
    const notes: string[] = []
    if (images.length < incoming.length) notes.push(`${incoming.length - images.length} file(s) skipped — not images`)
    if (sized.length < images.length) notes.push(`${images.length - sized.length} image(s) skipped — over 5 MB`)
    if (fresh.length > room) notes.push(`Only ${MAX_FILES} images allowed per product`)
    setError(notes.length ? notes.join('. ') + '.' : '')
  }

  const makeNewMain = (i: number) => setFiles([files[i], ...files.filter((_, j) => j !== i)])
  const removeNewFile = (i: number) => setFiles(files.filter((_, j) => j !== i))

  const removeExistingImage = (id: string) =>
    setRemovedImageIds((prev) => [...(prev ?? []), id])

  const makeExistingMain = (id: string) => {
    const img = existingImages.find((x) => x.id === id)
    if (!img) return
    setExistingImages([img, ...existingImages.filter((x) => x.id !== id)])
  }

  const totalImages =
    existingImages.filter((x) => !(removedImageIds ?? []).includes(x.id)).length + files.length

  // ── Submit ────────────────────────────────────────────────────────────────

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const sku = f.sku.trim().toUpperCase()
    const price = Number(f.price)
    const qty = Number(f.stock)
    if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(sku)) return setError('SKU can use letters, numbers, dots, dashes and underscores, with no spaces.')
    if (!f.category_id) return setError('Choose a category.')
    if (f.price === '' || !(price >= 0)) return setError('Enter a valid list price.')
    if (!Number.isInteger(qty) || qty < 0) return setError('Stock must be a whole number, 0 or more.')
    if (files.some((x) => x.size > MAX_IMAGE)) return setError('Each image must be 5 MB or smaller.')
    if (!navigator.onLine) return setError("You're offline. Adding a product needs an internet connection.")

    setBusy(true)

    // Resolve brand
    let brandId: string | null = f.brand_id && f.brand_id !== NEW ? f.brand_id : null
    if (f.brand_id === NEW) {
      const name = f.new_brand.trim()
      if (!name) { setBusy(false); return setError('Enter the brand name.') }
      const existing = brands.find((b) => b.name.toLowerCase() === name.toLowerCase())
      if (existing) brandId = existing.id
      else {
        const { data, error: berr } = await supabase.from('brands').insert({ name }).select('id').single()
        if (berr || !data) { setBusy(false); return setError('Could not create the brand. Please try again.') }
        brandId = data.id
      }
    }

    const specifications = Object.fromEntries(
      specs.filter((s) => s.k.trim() && String(s.v ?? '').trim()).map((s) => [s.k.trim(), String(s.v ?? '').trim()])
    )

    const problems: string[] = []

    // ── EDIT path ────────────────────────────────────────────────────────────
    if (isEdit && editProduct) {
      const { error: uerr } = await supabase
        .from('products')
        .update({
          name: f.name.trim(),
          barcode: f.barcode.trim() || null,
          description: f.description.trim() || null,
          category_id: f.category_id,
          brand_id: brandId,
          unit: f.unit.trim() || 'piece',
          actual_price: price,
          specifications,
          status: f.status,
        })
        .eq('id', editProduct.id)

      if (uerr) {
        setBusy(false)
        return setError('Could not update the product. Please try again.')
      }

      // Update inventory
      const { error: ierr } = await supabase
        .from('inventory')
        .update({ quantity_available: qty })
        .eq('product_id', editProduct.id)
      if (ierr) problems.push('the stock quantity')

      // Delete removed existing images from DB and storage
      for (const imgId of removedImageIds ?? []) {
        const img = existingImages.find((x) => x.id === imgId)
        await supabase.from('product_images').delete().eq('id', imgId)
        if (img) {
          // Extract storage path from URL
          const match = img.image_url.match(/product-images\/(.+)$/)
          if (match) await supabase.storage.from('product-images').remove([decodeURIComponent(match[1])])
        }
      }

      // Re-assign sort_order for remaining existing images
      const keepImages = existingImages.filter((x) => !(removedImageIds ?? []).includes(x.id))
      for (const [i, img] of keepImages.entries()) {
        await supabase.from('product_images').update({ sort_order: i }).eq('id', img.id)
      }

      // Upload new files
      const uploadOffset = keepImages.length
      const results = await Promise.all(files.map(async (file, i) => {
        const path = `${sku}/${Date.now()}-${i}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        const up = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type })
        if (up.error) return false
        const url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
        const ins = await supabase.from('product_images').insert({
          product_id: editProduct.id, image_url: url, sort_order: uploadOffset + i,
        })
        return !ins.error
      }))
      const imageFails = results.filter((ok) => !ok).length
      if (imageFails) problems.push(`${imageFails} image${imageFails > 1 ? 's' : ''}`)

      setBusy(false)
      onAdded(
        f.name.trim(),
        problems.length
          ? `Product updated, but ${problems.join(' and ')} could not be saved.`
          : undefined,
      )
      return
    }

    // ── ADD path ─────────────────────────────────────────────────────────────
    const { data: product, error: perr } = await supabase
      .from('products')
      .insert({
        sku, barcode: f.barcode.trim() || null, name: f.name.trim(),
        description: f.description.trim() || null, category_id: f.category_id,
        brand_id: brandId, unit: f.unit.trim() || 'piece', actual_price: price,
        specifications, status: f.status,
      })
      .select('id')
      .single()

    if (perr || !product) {
      setBusy(false)
      return setError(
        perr?.code === '23505'
          ? 'A product with this SKU or barcode already exists.'
          : 'Could not save the product. Please try again.',
      )
    }

    const { error: ierr } = await supabase
      .from('inventory')
      .insert({ product_id: product.id, quantity_available: qty })
    if (ierr) problems.push('the stock quantity')

    const results = await Promise.all(files.map(async (file, i) => {
      const path = `${sku}/${Date.now()}-${i}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
      const up = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type })
      if (up.error) return false
      const url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
      const ins = await supabase.from('product_images').insert({ product_id: product.id, image_url: url, sort_order: i })
      return !ins.error
    }))
    const imageFails = results.filter((ok) => !ok).length
    if (imageFails) problems.push(`${imageFails} image${imageFails > 1 ? 's' : ''}`)

    setBusy(false)
    onAdded(
      f.name.trim(),
      problems.length
        ? `The product was saved, but ${problems.join(' and ')} could not be saved. Check the storage setup and try again.`
        : undefined,
    )
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const keptExisting = existingImages.filter((x) => !(removedImageIds ?? []).includes(x.id))

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/30" aria-hidden onClick={onClose} />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? 'Edit product' : 'Add product'}
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-xl flex-col bg-[#f5f7f8] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e6ebed] px-5 py-4">
          <h2 className="text-xl font-bold text-[#2F4858]">{isEdit ? 'Edit product' : 'Add product'}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="rounded-md p-1 hover:bg-[#e6ebed] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F4858]"
          >
            <X size={22} aria-hidden />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <form id="add-product-form" onSubmit={submit} className="space-y-4">

            <div className="grid gap-4 md:grid-cols-2">
              <Field label="SKU *">
                <input
                  required
                  className={`${input} ${isEdit ? 'bg-[#e6ebed] cursor-not-allowed' : ''}`}
                  value={f.sku}
                  onChange={set('sku')}
                  autoCapitalize="characters"
                  readOnly={isEdit}
                />
              </Field>
              <Field label="Barcode" hint="Optional.">
                <div className="relative">
                  <input
                    className={`${input} pr-10`}
                    value={f.barcode}
                    onChange={set('barcode')}
                    inputMode="numeric"
                    placeholder="Scan or type barcode"
                  />
                  <button
                    type="button"
                    onClick={() => setBarcodeScannerOpen(true)}
                    aria-label="Scan barcode with camera"
                    title="Scan barcode"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[#4b5963] hover:bg-[#e6ebed] hover:text-[#2F4858] transition-colors"
                  >
                    <ScanLine size={18} aria-hidden />
                  </button>
                </div>
              </Field>
            </div>

            <Field label="Product name *">
              <input required className={input} value={f.name} onChange={set('name')} />
            </Field>

            <Field label="Description">
              <textarea className={`${input} min-h-24 py-2`} value={f.description} onChange={set('description')} />
            </Field>

            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Category *">
                <select required className={input} value={f.category_id} onChange={set('category_id')}>
                  <option value="">Choose a category</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{categoryLabel(c)}</option>)}
                </select>
              </Field>
              <Field label="Brand">
                <select className={input} value={f.brand_id} onChange={set('brand_id')}>
                  <option value="">No brand</option>
                  {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  <option value={NEW}>+ New brand…</option>
                </select>
              </Field>
            </div>
            {f.brand_id === NEW && (
              <Field label="New brand name">
                <input className={input} value={f.new_brand} onChange={set('new_brand')} />
              </Field>
            )}

            <div className="grid gap-4 md:grid-cols-3">
              <Field label="List price (₹) *">
                <input required type="number" min="0" step="0.01" inputMode="decimal" className={input} value={f.price} onChange={set('price')} />
              </Field>
              <Field label="Stock quantity *">
                <input required type="number" min="0" step="1" inputMode="numeric" className={input} value={f.stock} onChange={set('stock')} />
              </Field>
              <Field label="Unit">
                <input className={input} value={f.unit} onChange={set('unit')} />
              </Field>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Specifications</legend>
              {specs.map((s, i) => (
                <div key={i} className="flex gap-2">
                  <input aria-label={`Specification name ${i + 1}`} placeholder="e.g. Voltage" className={input} value={s.k}
                    onChange={(e) => setSpecs(specs.map((x, j) => j === i ? { ...x, k: e.target.value } : x))} />
                  <input aria-label={`Specification value ${i + 1}`} placeholder="e.g. 12V" className={input} value={s.v}
                    onChange={(e) => setSpecs(specs.map((x, j) => j === i ? { ...x, v: e.target.value } : x))} />
                  <button type="button" className={btnGhost} aria-label={`Remove specification ${i + 1}`}
                    onClick={() => setSpecs(specs.length > 1 ? specs.filter((_, j) => j !== i) : [{ k: '', v: '' }])}>
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
              ))}
              <button type="button" className={btnGhost} onClick={() => setSpecs([...specs, { k: '', v: '' }])}>
                <Plus size={18} aria-hidden className="mr-1" />Add specification
              </button>
            </fieldset>

            {/* Images */}
            <fieldset>
              <legend className="text-sm font-medium">
                Images <span className="font-normal text-[#4b5963]">({totalImages} of {MAX_FILES})</span>
              </legend>
              <p className="mt-1 text-xs text-[#4b5963]">JPG, PNG or WebP, up to 5 MB each. The first image is the main one.</p>

              {/* Existing images (edit mode) */}
              {keptExisting.length > 0 && (
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {keptExisting.map((img, i) => (
                    <li key={img.id} className="space-y-2 rounded-md bg-white p-2">
                      <div className="relative">
                        <img src={img.image_url} alt={`Image ${i + 1}`} className="aspect-square w-full rounded object-cover" />
                        {i === 0 && files.length === 0 && (
                          <span className="absolute left-1 top-1 rounded bg-[#F2B705] px-2 text-xs font-bold">Main</span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        {i > 0 && (
                          <button type="button" className={`${btnGhost} flex-1 px-2 text-xs`} onClick={() => makeExistingMain(img.id)}>
                            Make main
                          </button>
                        )}
                        <button type="button" className={`${btnGhost} ${i === 0 ? 'flex-1' : ''} px-2`}
                          aria-label={`Remove image ${i + 1}`} onClick={() => removeExistingImage(img.id)}>
                          <X size={18} aria-hidden />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {/* New file previews */}
              {files.length > 0 && (
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {files.map((file, i) => (
                    <li key={`${file.name}-${file.size}-${file.lastModified}`} className="space-y-2 rounded-md bg-white p-2">
                      <div className="relative">
                        {previews[i] && <img src={previews[i]} alt={file.name} className="aspect-square w-full rounded object-cover" />}
                        {i === 0 && keptExisting.length === 0 && (
                          <span className="absolute left-1 top-1 rounded bg-[#F2B705] px-2 text-xs font-bold">Main</span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        {i > 0 && (
                          <button type="button" className={`${btnGhost} flex-1 px-2 text-xs`} onClick={() => makeNewMain(i)}>
                            Make main
                          </button>
                        )}
                        <button type="button" className={`${btnGhost} ${i === 0 ? 'flex-1' : ''} px-2`}
                          aria-label={`Remove ${file.name}`} onClick={() => removeNewFile(i)}>
                          <X size={18} aria-hidden />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <label className={`${btnGhost} mt-3 cursor-pointer focus-within:outline focus-within:outline-2 ${totalImages >= MAX_FILES ? 'pointer-events-none opacity-50' : ''}`}>
                <ImagePlus size={18} aria-hidden className="mr-2" />Add images
                <input type="file" multiple accept="image/*" className="sr-only" disabled={totalImages >= MAX_FILES}
                  onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
              </label>
            </fieldset>

            <Field label="Status" hint="Draft products are hidden from the catalogue.">
              <select className={input} value={f.status} onChange={set('status')}>
                <option value="active">Active</option>
                <option value="draft">Draft</option>
              </select>
            </Field>

            {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
          </form>
        </div>

        {/* Sticky footer */}
        <div className="border-t border-[#e6ebed] px-5 py-4">
          <button
            type="submit"
            form="add-product-form"
            disabled={busy}
            className={`${btnPrimary} w-full disabled:opacity-60`}
          >
            {busy ? 'Saving…' : isEdit ? 'Update product' : 'Save product'}
          </button>
        </div>
      </div>

      {/* Barcode scanner — rendered outside the panel div so it overlays everything */}
      {barcodeScannerOpen && (
        <BarcodeScanner
          onScanned={(value) => {
            setF((prev) => ({ ...prev, barcode: value }))
            setBarcodeScannerOpen(false)
          }}
          onClose={() => setBarcodeScannerOpen(false)}
        />
      )}
    </>
  )
}
