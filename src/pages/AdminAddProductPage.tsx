import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ImagePlus, Loader2, Plus, ScanLine, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { btnGhost, btnPrimary, input } from '../styles/ui'
import BarcodeScanner from '../components/BarcodeScanner'

const NEW = '__new__'
const MAX_IMAGE = 5 * 1024 * 1024
const MAX_FILES = 8

type Option = { id: string; name: string; parent_id?: string | null }
type ExistingImage = { id: string; image_url: string; sort_order: number }
type StockAction = 'set' | 'add' | 'remove'

const empty = {
  sku: '', barcode: '', name: '', description: '', category_id: '',
  brand_id: '', new_brand: '', unit: 'piece', price: '', stock: '0',
  wholesale_discount_percentage: '0',
  status: 'active',
}

type FieldErrors = Partial<Record<keyof typeof empty | 'new_brand_field', string>>

// ── Field component with per-field error ──────────────────────────────────────

const Field = ({
  label, hint, error, children,
}: {
  label: string; hint?: string; error?: string; children: ReactNode
}) => (
  <label className="block text-sm font-medium">
    {label}
    <div className="mt-1">{children}</div>
    {error
      ? <span className="mt-1 block text-xs font-normal text-[#b3261e]">{error}</span>
      : hint
      ? <span className="mt-1 block text-xs font-normal text-[#4b5963]">{hint}</span>
      : null}
  </label>
)

// Red border helper
const fieldCls = (base: string, hasError?: boolean) =>
  `${base} ${hasError ? 'border-[#b3261e] bg-[#fff5f5]' : ''}`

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
  wholesale_discount_percentage: number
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

// ── Validation (pure, no DB) ──────────────────────────────────────────────────

function validateFields(
  f: typeof empty,
  isEdit: boolean,
  stockAction: StockAction,
  availableStock: number,
): FieldErrors {
  const errs: FieldErrors = {}
  const sku = f.sku.trim().toUpperCase()
  if (!isEdit) {
    if (!sku) errs.sku = 'SKU is required.'
    else if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(sku))
      errs.sku = 'Letters, numbers, dots, dashes and underscores only. No spaces.'
  }
  if (!f.name.trim()) errs.name = 'Product name is required.'
  if (!f.category_id) errs.category_id = 'Choose a category.'
  const price = Number(f.price)
  if (f.price === '' || isNaN(price) || price < 0) errs.price = 'Enter a valid price (0 or more).'
  const discount = Number(f.wholesale_discount_percentage)
  if (
    f.wholesale_discount_percentage === '' ||
    !Number.isFinite(discount) ||
    discount < 0 ||
    discount > 100
  ) {
    errs.wholesale_discount_percentage = 'Discount must be between 0 and 100.'
  }
  const qty = Number(f.stock)
  const minQty = isEdit && stockAction !== 'set' ? 1 : 0
  if (f.stock === '' || !Number.isInteger(qty) || qty < minQty) {
    errs.stock = minQty > 0 ? 'Enter a whole quantity greater than 0.' : 'Must be a whole number, 0 or more.'
  } else if (isEdit && stockAction === 'remove' && qty > availableStock) {
    errs.stock = `Cannot remove more than the current stock (${availableStock}).`
  }
  if (f.brand_id === NEW && !f.new_brand.trim()) errs.new_brand_field = 'Enter the new brand name.'
  return errs
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function AddProductPanel({ onClose, onAdded, editProduct }: Props) {
  const [f, setF] = useState(empty)
  const [specs, setSpecs] = useState([{ k: '', v: '' }])
  const [files, setFiles] = useState<File[]>([])
  const [existingImages, setExistingImages] = useState<ExistingImage[]>([])
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([])
  const [categories, setCategories] = useState<Option[]>([])
  const [brands, setBrands] = useState<Option[]>([])
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false)
  const [previews, setPreviews] = useState<string[]>([])
  const [stockAction, setStockAction] = useState<StockAction>('set')

  // ── Auto-lookup state ──────────────────────────────────────────────────────
  // null = not looked up yet, 'looking' = in progress, 'found' = switched to edit, 'not_found' = clean add
  const [lookupStatus, setLookupStatus] = useState<null | 'looking' | 'found' | 'not_found'>(null)
  const [internalEdit, setInternalEdit] = useState<EditProductData | null>(null)

  // Combined: either the prop-driven edit or the scan-discovered one
  const activeEdit = editProduct ?? internalEdit
  const effectiveIsEdit = !!activeEdit

  // ── Fetch product by SKU or barcode ───────────────────────────────────────
  const lookupProduct = async (sku: string, barcode: string) => {
    const val = barcode.trim() || sku.trim().toUpperCase()
    if (!val) return
    setLookupStatus('looking')
    setSubmitError('')

    const { data } = await supabase
      .from('products')
      .select('id, sku, barcode, name, description, category_id, brand_id, unit, actual_price, wholesale_discount_percentage, specifications, status, product_images(id, image_url, sort_order), inventory(quantity_available)')
      .or(`sku.eq.${sku.trim().toUpperCase()},barcode.eq.${barcode.trim()}`)
      .neq('status', 'deleted')
      .maybeSingle()

    if (!data) {
      setLookupStatus('not_found')
      return
    }

    // Product found — build EditProductData and switch to edit mode
    const inv = Array.isArray(data.inventory) ? data.inventory[0] : data.inventory
    const found: EditProductData = {
      id: data.id,
      sku: data.sku,
      barcode: data.barcode,
      name: data.name,
      description: data.description,
      category_id: data.category_id,
      brand_id: data.brand_id,
      unit: data.unit,
      actual_price: data.actual_price,
      wholesale_discount_percentage: Number(data.wholesale_discount_percentage ?? 0),
      stock: (inv as { quantity_available: number } | null)?.quantity_available ?? 0,
      status: data.status,
      specifications: data.specifications ?? {},
      product_images: (data.product_images as ExistingImage[] ?? []),
    }
    setInternalEdit(found)
    setLookupStatus('found')
  }

  // Update a field and re-validate if the form has been touched
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => {
    const updated = { ...f, [k]: e.target.value }
    setF(updated)
    if (touched) setFieldErrors(validateFields(updated, effectiveIsEdit, stockAction, activeEdit?.stock ?? 0))
    setSubmitError('')
  }

  const changeStockAction = (e: { target: { value: string } }) => {
    const action = e.target.value as StockAction
    const updated = {
      ...f,
      stock: action === 'set' ? String(activeEdit?.stock ?? 0) : '',
    }
    setStockAction(action)
    setF(updated)
    if (touched) setFieldErrors(validateFields(updated, effectiveIsEdit, action, activeEdit?.stock ?? 0))
    setSubmitError('')
  }

  // Pre-fill when editing
  useEffect(() => {
    if (activeEdit) {
      const filled = {
        sku: activeEdit.sku,
        barcode: activeEdit.barcode ?? '',
        name: activeEdit.name,
        description: activeEdit.description ?? '',
        category_id: activeEdit.category_id,
        brand_id: activeEdit.brand_id ?? '',
        new_brand: '',
        unit: activeEdit.unit,
        price: String(activeEdit.actual_price),
        stock: String(activeEdit.stock),
        wholesale_discount_percentage: String(activeEdit.wholesale_discount_percentage ?? 0),
        status: activeEdit.status,
      }
      setF(filled)
      const specEntries = Object.entries(activeEdit.specifications ?? {})
      setSpecs(specEntries.length > 0 ? specEntries.map(([k, v]) => ({ k, v: String(v ?? '') })) : [{ k: '', v: '' }])
      const sorted = [...(activeEdit.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)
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
    setFieldErrors({})
    setSubmitError('')
    setTouched(false)
  }, [activeEdit])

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
      if (c.error || b.error) return setSubmitError('Could not load categories and brands. Check your connection and reload.')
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
    const totalExisting = existingImages.length - removedImageIds.length
    const room = MAX_FILES - files.length - totalExisting
    setFiles([...files, ...fresh.slice(0, room)])
    const notes: string[] = []
    if (images.length < incoming.length) notes.push(`${incoming.length - images.length} file(s) skipped — not images`)
    if (sized.length < images.length) notes.push(`${images.length - sized.length} image(s) skipped — over 5 MB`)
    if (fresh.length > room) notes.push(`Only ${MAX_FILES} images allowed per product`)
    if (notes.length) setSubmitError(notes.join('. ') + '.')
  }

  const makeNewMain = (i: number) => setFiles([files[i], ...files.filter((_, j) => j !== i)])
  const removeNewFile = (i: number) => setFiles(files.filter((_, j) => j !== i))
  const removeExistingImage = (id: string) => setRemovedImageIds((prev) => [...prev, id])
  const makeExistingMain = (id: string) => {
    const img = existingImages.find((x) => x.id === id)
    if (!img) return
    setExistingImages([img, ...existingImages.filter((x) => x.id !== id)])
  }

  const totalImages = existingImages.filter((x) => !removedImageIds.includes(x.id)).length + files.length

  // ── Submit ────────────────────────────────────────────────────────────────

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitError('')
    setTouched(true)

    // Run field validation
    const stockActionToApply = stockAction
    const errs = validateFields(f, effectiveIsEdit, stockActionToApply, activeEdit?.stock ?? 0)
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    if (!navigator.onLine) return setSubmitError("You're offline. Please check your connection.")

    setBusy(true)

    const sku = f.sku.trim().toUpperCase()
    const price = Number(f.price)
    const qty = Number(f.stock)

    const specifications = Object.fromEntries(
      specs.filter((s) => s.k.trim() && String(s.v ?? '').trim())
           .map((s) => [s.k.trim(), String(s.v ?? '').trim()])
    )

    // ── Duplicate checks (add mode only) ─────────────────────────────────────
    if (!effectiveIsEdit) {
      // 1. Duplicate SKU
      const { data: skuCheck } = await supabase
        .from('products')
        .select('id')
        .eq('sku', sku)
        .neq('status', 'deleted')
        .maybeSingle()

      if (skuCheck) {
        setBusy(false)
        setFieldErrors((prev) => ({ ...prev, sku: `SKU "${sku}" already exists.` }))
        return
      }

      // 2. Duplicate name + specifications
      if (f.name.trim() && Object.keys(specifications).length > 0) {
        const { data: nameCheck } = await supabase
          .from('products')
          .select('id, specifications')
          .ilike('name', f.name.trim())
          .neq('status', 'deleted')

        const specStr = JSON.stringify(specifications)
        const dup = (nameCheck ?? []).find(
          (p) => JSON.stringify(p.specifications) === specStr
        )
        if (dup) {
          setBusy(false)
          setSubmitError('A product with the same name and specifications already exists.')
          return
        }
      }
    }

    // ── Resolve brand ─────────────────────────────────────────────────────────
    let brandId: string | null = f.brand_id && f.brand_id !== NEW ? f.brand_id : null
    if (f.brand_id === NEW) {
      const name = f.new_brand.trim()
      const existing = brands.find((b) => b.name.toLowerCase() === name.toLowerCase())
      if (existing) {
        brandId = existing.id
      } else {
        const { data, error: berr } = await supabase.from('brands').insert({ name }).select('id').single()
        if (berr || !data) { setBusy(false); return setSubmitError('Could not create the brand. Please try again.') }
        brandId = data.id
      }
    }

    const problems: string[] = []

    // ── EDIT path ─────────────────────────────────────────────────────────────
    if (effectiveIsEdit && activeEdit) {
      // Duplicate name + specs check (excluding current product)
      if (f.name.trim() && Object.keys(specifications).length > 0) {
        const { data: nameCheck } = await supabase
          .from('products')
          .select('id, specifications')
          .ilike('name', f.name.trim())
          .neq('status', 'deleted')
          .neq('id', activeEdit.id)

        const specStr = JSON.stringify(specifications)
        const dup = (nameCheck ?? []).find(
          (p) => JSON.stringify(p.specifications) === specStr
        )
        if (dup) {
          setBusy(false)
          setSubmitError('Another product with the same name and specifications already exists.')
          return
        }
      }

      let stockAdjustment: { currentStock: number | null; nextStock: number } | null = null
      if (stockActionToApply !== 'set') {
        const { data: currentInventory, error: stockReadError } = await supabase
          .from('inventory')
          .select('quantity_available')
          .eq('product_id', activeEdit.id)
          .maybeSingle()

        if (stockReadError) {
          setBusy(false)
          return setSubmitError('Could not load the current stock. Please try again.')
        }

        const currentStock = Number(currentInventory?.quantity_available ?? 0)
        if (stockActionToApply === 'remove' && qty > currentStock) {
          setBusy(false)
          setFieldErrors((prev) => ({
            ...prev,
            stock: `Cannot remove more than the current stock (${currentStock}).`,
          }))
          return
        }

        stockAdjustment = {
          currentStock: currentInventory ? currentStock : null,
          nextStock: stockActionToApply === 'add' ? currentStock + qty : currentStock - qty,
        }
      }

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
          wholesale_discount_percentage: Number(f.wholesale_discount_percentage),
          specifications,
          status: f.status,
        })
        .eq('id', activeEdit.id)

      if (uerr) { setBusy(false); return setSubmitError('Could not update the product. Please try again.') }

      if (stockActionToApply === 'set') {
        const { error: ierr } = await supabase
          .from('inventory')
          .update({ quantity_available: qty })
          .eq('product_id', activeEdit.id)
        if (ierr) problems.push('the stock quantity')
      } else if (stockAdjustment?.currentStock === null) {
        const { error: ierr } = await supabase
          .from('inventory')
          .insert({ product_id: activeEdit.id, quantity_available: stockAdjustment.nextStock })
        if (ierr) problems.push('the stock quantity')
      } else if (stockAdjustment) {
        const { data: updatedInventory, error: ierr } = await supabase
          .from('inventory')
          .update({ quantity_available: stockAdjustment.nextStock })
          .eq('product_id', activeEdit.id)
          .eq('quantity_available', stockAdjustment.currentStock)
          .select('product_id')
          .maybeSingle()

        if (ierr) problems.push('the stock quantity')
        else if (!updatedInventory) {
          problems.push('the stock quantity (it changed during this edit; reopen and retry)')
        }
      }

      for (const imgId of removedImageIds) {
        const img = existingImages.find((x) => x.id === imgId)
        await supabase.from('product_images').delete().eq('id', imgId)
        if (img) {
          const match = img.image_url.match(/product-images\/(.+)$/)
          if (match) await supabase.storage.from('product-images').remove([decodeURIComponent(match[1])])
        }
      }

      const keepImages = existingImages.filter((x) => !removedImageIds.includes(x.id))
      for (const [i, img] of keepImages.entries()) {
        await supabase.from('product_images').update({ sort_order: i }).eq('id', img.id)
      }

      const uploadOffset = keepImages.length
      const results = await Promise.all(files.map(async (file, i) => {
        const path = `${sku}/${Date.now()}-${i}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        const up = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type })
        if (up.error) return false
        const url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
        const ins = await supabase.from('product_images').insert({ product_id: activeEdit.id, image_url: url, sort_order: uploadOffset + i })
        return !ins.error
      }))
      const imageFails = results.filter((ok) => !ok).length
      if (imageFails) problems.push(`${imageFails} image${imageFails > 1 ? 's' : ''}`)

      setBusy(false)
      onAdded(f.name.trim(), problems.length ? `Product updated, but ${problems.join(' and ')} could not be saved.` : undefined)
      return
    }

    // ── ADD path ──────────────────────────────────────────────────────────────
    const { data: product, error: perr } = await supabase
      .from('products')
      .insert({
        sku, barcode: f.barcode.trim() || null, name: f.name.trim(),
        description: f.description.trim() || null, category_id: f.category_id,
        brand_id: brandId, unit: f.unit.trim() || 'piece', actual_price: price,
        wholesale_discount_percentage: Number(f.wholesale_discount_percentage),
        specifications, status: f.status,
      })
      .select('id')
      .single()

    if (perr || !product) {
      setBusy(false)
      return setSubmitError(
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

  const keptExisting = existingImages.filter((x) => !removedImageIds.includes(x.id))
  const fe = fieldErrors  // shorthand

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30" aria-hidden onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={effectiveIsEdit ? 'Edit product' : 'Add product'}
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-2xl flex-col bg-[#f5f7f8] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e6ebed] px-5 py-4">
          <div>
            <h2 className="text-xl font-bold text-[#2F4858]">
              {effectiveIsEdit ? 'Edit product' : 'Add product'}
            </h2>
            {/* Lookup status indicator */}
            {lookupStatus === 'looking' && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-[#4b5963]">
                <Loader2 size={12} className="animate-spin" aria-hidden />Looking up product…
              </p>
            )}
            {lookupStatus === 'found' && (
              <p className="mt-0.5 text-xs text-[#1d4d2f] font-medium">
                ✓ Product found — editing existing product
              </p>
            )}
            {lookupStatus === 'not_found' && (
              <p className="mt-0.5 text-xs text-[#4b5963]">No existing product found — adding new</p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Close panel"
            className="rounded-md p-1 hover:bg-[#e6ebed] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2F4858]">
            <X size={22} aria-hidden />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
          <form id="add-product-form" onSubmit={submit} className="space-y-5">
            <section className="space-y-4 rounded-xl border border-[#dfe4e6] bg-white p-4 sm:p-5">
              <div>
                <h3 className="font-semibold text-[#2F4858]">Product details</h3>
                <p className="mt-1 text-xs text-[#4b5963]">Identifiers, catalogue information, and visibility.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="SKU *" error={fe.sku}>
                  <input
                    className={fieldCls(`${input} ${effectiveIsEdit ? 'bg-[#e6ebed] cursor-not-allowed' : ''}`, !!fe.sku)}
                    value={f.sku}
                    onChange={set('sku')}
                    autoCapitalize="characters"
                    readOnly={effectiveIsEdit}
                    placeholder="e.g. DRILL001"
                    onBlur={() => {
                      if (!effectiveIsEdit && f.sku.trim()) {
                        lookupProduct(f.sku, f.barcode)
                      }
                    }}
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
                      onBlur={() => {
                        if (!effectiveIsEdit && f.barcode.trim()) {
                          lookupProduct(f.sku, f.barcode)
                        }
                      }}
                    />
                    <button type="button" onClick={() => setBarcodeScannerOpen(true)}
                      aria-label="Scan barcode with camera" title="Scan barcode"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[#4b5963] hover:bg-[#e6ebed] hover:text-[#2F4858] transition-colors">
                      <ScanLine size={18} aria-hidden />
                    </button>
                  </div>
                </Field>

                <div className="sm:col-span-2">
                  <Field label="Product name *" error={fe.name}>
                    <input
                      className={fieldCls(input, !!fe.name)}
                      value={f.name}
                      onChange={set('name')}
                      placeholder="e.g. Cordless Drill"
                    />
                  </Field>
                </div>

                <div className="sm:col-span-2">
                  <Field label="Description">
                    <textarea
                      className={`${input} min-h-24 py-2`}
                      value={f.description}
                      onChange={set('description')}
                      placeholder="Add product details or notes"
                    />
                  </Field>
                </div>

                <Field label="Category *" error={fe.category_id}>
                  <select className={fieldCls(input, !!fe.category_id)} value={f.category_id} onChange={set('category_id')}>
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
                {f.brand_id === NEW && (
                  <div className="sm:col-span-2">
                    <Field label="New brand name" error={fe.new_brand_field}>
                      <input className={fieldCls(input, !!fe.new_brand_field)} value={f.new_brand} onChange={set('new_brand')} />
                    </Field>
                  </div>
                )}
                <Field label="Unit">
                  <input className={input} value={f.unit} onChange={set('unit')} placeholder="e.g. piece, box" />
                </Field>
                <Field label="Status" hint="Draft products are hidden from the catalogue.">
                  <select className={input} value={f.status} onChange={set('status')}>
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                  </select>
                </Field>
              </div>
            </section>

            <section className="space-y-5 rounded-xl border border-[#dfe4e6] bg-white p-4 sm:p-5">
              <div>
                <h3 className="font-semibold text-[#2F4858]">Pricing & inventory</h3>
                <p className="mt-1 text-xs text-[#4b5963]">Set the list price, wholesale price, and available stock.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="List price (₹) *" error={fe.price}>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    className={fieldCls(input, !!fe.price)}
                    value={f.price}
                    onChange={set('price')}
                  />
                </Field>
                <Field
                  label="Wholesale Discount (%)"
                  hint="Common wholesale discount available to all approved dealers."
                  error={fe.wholesale_discount_percentage}
                >
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    className={fieldCls(input, !!fe.wholesale_discount_percentage)}
                    value={f.wholesale_discount_percentage}
                    onChange={set('wholesale_discount_percentage')}
                    placeholder="Enter discount percentage"
                  />
                  <p className="mt-2 text-sm font-medium text-[#1d4d2f]">
                    Wholesale price: ₹
                    {(
                      Number(f.price || 0) *
                      (1 - Number(f.wholesale_discount_percentage || 0) / 100)
                    ).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                </Field>
              </div>

              <div className="space-y-3 border-t border-[#e6ebed] pt-4">
                <div>
                  <h4 className="text-sm font-semibold text-[#2F4858]">Inventory</h4>
                  <p className="mt-1 text-xs text-[#4b5963]">
                    {effectiveIsEdit
                      ? `Current stock: ${activeEdit?.stock ?? 0}`
                      : 'Set the starting quantity for this product.'}
                  </p>
                </div>
                <div className={effectiveIsEdit ? 'grid gap-4 sm:grid-cols-2' : 'max-w-sm'}>
                  {effectiveIsEdit && (
                    <label className="block text-sm font-medium">
                      Stock action
                      <select
                        className={`${input} mt-1`}
                        value={stockAction}
                        onChange={changeStockAction}
                        disabled={busy}
                      >
                        <option value="set">Set exact stock</option>
                        <option value="add">Add items</option>
                        <option value="remove">Remove items</option>
                      </select>
                    </label>
                  )}
                  <Field
                    label={stockAction === 'add' ? 'Quantity to add *' : stockAction === 'remove' ? 'Quantity to remove *' : effectiveIsEdit ? 'Stock quantity *' : 'Starting stock *'}
                    error={fe.stock}
                  >
                    <input
                      type="number"
                      min={effectiveIsEdit && stockAction !== 'set' ? 1 : 0}
                      step="1"
                      inputMode="numeric"
                      className={fieldCls(input, !!fe.stock)}
                      value={f.stock}
                      onChange={set('stock')}
                      disabled={busy}
                    />
                  </Field>
                </div>
                {effectiveIsEdit && stockAction !== 'set' && (
                  <p className="rounded-md bg-[#f1f4f5] px-3 py-2 text-sm text-[#2F4858]">
                    Stock after this change:{' '}
                    <span className="font-semibold">
                      {(activeEdit?.stock ?? 0) + (stockAction === 'add' ? 1 : -1) * Number(f.stock || 0)}
                    </span>
                  </p>
                )}
              </div>
            </section>

            {/* Specifications */}
            <fieldset className="space-y-3 rounded-xl border border-[#dfe4e6] bg-white p-4 sm:p-5">
              <legend className="px-1 text-sm font-semibold text-[#2F4858]">Specifications</legend>
              {specs.map((s, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2">
                  <input aria-label={`Specification name ${i + 1}`} placeholder="e.g. Voltage"
                    className={input} value={s.k}
                    onChange={(e) => setSpecs(specs.map((x, j) => j === i ? { ...x, k: e.target.value } : x))} />
                  <input aria-label={`Specification value ${i + 1}`} placeholder="e.g. 12V"
                    className={input} value={s.v}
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
            <fieldset className="space-y-3 rounded-xl border border-[#dfe4e6] bg-white p-4 sm:p-5">
              <legend className="px-1 text-sm font-semibold text-[#2F4858]">
                Images <span className="font-normal text-[#4b5963]">({totalImages} of {MAX_FILES})</span>
              </legend>
              <p className="mt-1 text-xs text-[#4b5963]">JPG, PNG or WebP, up to 5 MB each. The first image is the main one.</p>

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

            {/* Non-field errors */}
            {submitError && <p role="alert" className="text-sm text-[#b3261e]">{submitError}</p>}
          </form>
        </div>

        {/* Footer */}
        <div className="border-t border-[#e6ebed] px-5 py-4">
          <button type="submit" form="add-product-form" disabled={busy}
            className={`${btnPrimary} w-full disabled:opacity-60`}>
            {busy ? 'Saving…' : effectiveIsEdit ? 'Update product' : 'Save product'}
          </button>
        </div>
      </div>

      {barcodeScannerOpen && (
        <BarcodeScanner
          onScanned={(value) => {
            setF((prev) => ({ ...prev, barcode: value }))
            setBarcodeScannerOpen(false)
            // Trigger lookup with scanned barcode
            if (!effectiveIsEdit) lookupProduct(f.sku, value)
          }}
          onClose={() => setBarcodeScannerOpen(false)}
        />
      )}
    </>
  )
}
