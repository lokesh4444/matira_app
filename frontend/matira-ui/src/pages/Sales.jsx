import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { salesApi, productsApi, packagingApi } from '../lib/api'
import { formatINR, today, getMonths } from '../lib/utils'
import { useToast } from '../context/ToastContext'
import PageShell from '../components/PageShell'
import Modal from '../components/Modal'
import KpiCard from '../components/KpiCard'
import ConfirmDialog from '../components/ConfirmDialog'
import { Plus, Trash2, IndianRupee, AlertCircle, Hash, Package, Pencil, ShoppingCart, ChevronDown, ChevronRight, Check } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

const DEFAULTS = { product_name: '', product_id: '', date: today(), customer_name: '', customer_phone: '', package_config: '', quantity_units: '', sell_price_per_unit: '', payment_status: 'Paid', payment_mode: 'Cash', amount_received: '', sale_type: 'Commercial Sale', notes: '' }
const STATUS_CLS = { Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200', Pending: 'bg-red-50 text-red-700 border-red-200', Partial: 'bg-amber-50 text-amber-700 border-amber-200' }

export default function Sales() {
  const toast = useToast()
  const qc = useQueryClient()
  const [searchParams] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [fp, setFp] = useState(searchParams.get('product') || '')
  const [fm, setFm] = useState(''); const [fs, setFs] = useState(''); const [ft, setFt] = useState(''); const [fc, setFc] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [paidConfirm, setPaidConfirm] = useState(null) // { type: 'single'|'group', name, id, group, label }
  const { register, handleSubmit, reset, watch, setValue } = useForm({ defaultValues: DEFAULTS })
  const months = getMonths()
  const [expanded, setExpanded] = useState({})

  // Cart state
  const [cart, setCart] = useState([])
  const [itemProduct, setItemProduct] = useState('')
  const [itemPackages, setItemPackages] = useState([])
  const [itemPkgName, setItemPkgName] = useState('')
  const [itemSelectedPkg, setItemSelectedPkg] = useState(null)
  const [itemQty, setItemQty] = useState('')
  const [itemPrice, setItemPrice] = useState('')
  const [itemDiscount, setItemDiscount] = useState('')

  // Edit mode state
  const [selectedPkg, setSelectedPkg] = useState(null)
  const [discount, setDiscount] = useState('')
  const [packages, setPackages] = useState([])
  const qty = parseFloat(watch('quantity_units')) || 0
  const price = parseFloat(watch('sell_price_per_unit')) || 0
  const payStatus = watch('payment_status')

  const { data: products = [] } = useQuery({ queryKey: ['products'], queryFn: productsApi.list })

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['sales', fp, fm, fs, ft, fc],
    queryFn: async () => {
      const params = { ...(fm && { month: fm }), ...(fs && { payment_status: fs }), ...(ft && { sale_type: ft }), ...(fc && { customer: fc }) }
      const data = fp ? await salesApi.list(fp, params) : await salesApi.listAll(params)
      // Dedup by product_name + id (IDs are per-sheet, not globally unique)
      const seen = new Set()
      const deduped = []
      for (const r of data) {
        const key = `${r.product_name}_${r.id}`
        if (seen.has(key)) continue
        seen.add(key)
        deduped.push(r)
      }
      return deduped.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    },
    enabled: fp ? true : products.length > 0,
    keepPreviousData: false,
  })

  // Group rows by order_id (or treat each as standalone if no order_id)
  const grouped = useMemo(() => {
    const groups = []
    const orderMap = {}
    for (const row of rows) {
      const oid = row.order_id
      if (oid) {
        if (!orderMap[oid]) {
          orderMap[oid] = { order_id: oid, items: [], date: row.date, customer_name: row.customer_name, customer_phone: row.customer_phone, payment_status: row.payment_status, payment_mode: row.payment_mode, sale_type: row.sale_type, notes: row.notes }
          groups.push(orderMap[oid])
        }
        orderMap[oid].items.push(row)
      } else {
        groups.push({ order_id: null, items: [row], date: row.date, customer_name: row.customer_name, customer_phone: row.customer_phone, payment_status: row.payment_status, payment_mode: row.payment_mode, sale_type: row.sale_type, notes: row.notes })
      }
    }
    // Calculate totals per group
    for (const g of groups) {
      g.totalValue = g.items.reduce((s, r) => s + parseFloat(r.total_value || 0), 0)
      g.totalQty = g.items.reduce((s, r) => s + parseFloat(r.quantity_units || 0), 0)
      g.totalBalance = g.items.reduce((s, r) => s + parseFloat(r.balance_due || 0), 0)
      g.productSummary = g.items.map(r => r.product_name).filter((v, i, a) => a.indexOf(v) === i).join(', ')
      // Overall status: if all paid -> Paid, if all pending -> Pending, else Partial
      const statuses = [...new Set(g.items.map(r => r.payment_status))]
      g.payment_status = statuses.length === 1 ? statuses[0] : 'Partial'
    }
    return groups
  }, [rows])

  const [cartSaving, setCartSaving] = useState(false)

  // Cart item handlers
  async function onItemProductChange(name) {
    setItemProduct(name)
    setItemPkgName(''); setItemSelectedPkg(null); setItemPrice(''); setItemDiscount('')
    if (!name) { setItemPackages([]); return }
    try { const d = await packagingApi.list(name); setItemPackages(d) } catch { setItemPackages([]) }
  }

  function onItemPkgChange(variantName) {
    setItemPkgName(variantName)
    const pkg = itemPackages.find(p => p.variant_name === variantName)
    setItemSelectedPkg(pkg || null)
    setItemDiscount('')
    if (pkg) setItemPrice(String(pkg.sell_price || ''))
  }

  function onItemDiscountChange(val) {
    setItemDiscount(val)
    if (!itemSelectedPkg) return
    const d = parseFloat(val) || 0
    const fillQty = parseFloat(itemSelectedPkg.fill_quantity_kg) || 1
    const originalSell = parseFloat(itemSelectedPkg.sell_price) || 0
    setItemPrice(String(Math.round(Math.max(0, originalSell - d * fillQty) * 100) / 100))
  }

  function addToCart() {
    if (!itemProduct || !itemQty || !itemPrice) { toast('Fill product, qty and price', 'error'); return }
    const p = products.find(x => x.name === itemProduct)
    setCart(prev => [...prev, {
      key: Date.now(),
      product_name: itemProduct,
      product_id: p?.id || '',
      package_config: itemPkgName,
      quantity_units: itemQty,
      sell_price_per_unit: itemPrice,
      total: (parseFloat(itemQty) * parseFloat(itemPrice)).toFixed(2),
    }])
    setItemProduct(''); setItemPackages([]); setItemPkgName('')
    setItemSelectedPkg(null); setItemQty(''); setItemPrice(''); setItemDiscount('')
  }

  function removeFromCart(key) { setCart(prev => prev.filter(c => c.key !== key)) }
  const cartTotal = cart.reduce((s, c) => s + parseFloat(c.total || 0), 0)

  async function saveCart(formData) {
    if (cart.length === 0) { toast('Add at least one item to the cart', 'error'); return }
    setCartSaving(true)
    const orderId = `ORD${Date.now()}`
    try {
      for (const item of cart) {
        const total = +item.quantity_units * +item.sell_price_per_unit
        const received = formData.payment_status === 'Paid' ? total : formData.payment_status === 'Pending' ? 0 : +(formData.amount_received || 0)
        await salesApi.create({
          ...formData,
          order_id: orderId,
          product_name: item.product_name,
          product_id: item.product_id,
          package_config: item.package_config,
          quantity_units: +item.quantity_units,
          sell_price_per_unit: +item.sell_price_per_unit,
          amount_received: received,
        })
      }
      toast(`${cart.length} item(s) saved — Total: ${formatINR(cartTotal)}`)
      qc.invalidateQueries({ queryKey: ['sales'] })
      closeModal()
    } catch (e) {
      toast(e.message || 'Failed to save', 'error')
    } finally { setCartSaving(false) }
  }

  // Mark as paid
  const markPaidMut = useMutation({
    mutationFn: ({ name, id }) => salesApi.markPaid(name, id),
    onSuccess: () => { toast('Marked as Paid'); qc.invalidateQueries({ queryKey: ['sales'] }) },
    onError: e => toast(e.message, 'error'),
  })

  async function markGroupPaid(group) {
    for (const item of group.items) {
      if (item.payment_status !== 'Paid') {
        await salesApi.markPaid(item.product_name, item.id)
      }
    }
    toast('All items marked as Paid')
    qc.invalidateQueries({ queryKey: ['sales'] })
  }

  // Edit mode
  const updateMut = useMutation({
    mutationFn: d => {
      const total = +d.quantity_units * +d.sell_price_per_unit
      const received = d.payment_status === 'Paid' ? total : d.payment_status === 'Pending' ? 0 : +d.amount_received
      return salesApi.update(editTarget.product_name, editTarget.id, { ...d, quantity_units: +d.quantity_units, sell_price_per_unit: +d.sell_price_per_unit, amount_received: received })
    },
    onSuccess: () => { toast('Sale updated'); qc.invalidateQueries({ queryKey: ['sales'] }); closeModal() },
    onError: e => toast(e.message, 'error'),
  })

  const deleteMut = useMutation({
    mutationFn: ({ name, id }) => salesApi.remove(name, id),
    onSuccess: () => { toast('Deleted'); qc.invalidateQueries({ queryKey: ['sales'] }) },
    onError: e => toast(e.message, 'error'),
  })

  async function onProductChange(name) {
    const p = products.find(x => x.name === name)
    setValue('product_id', p?.id || '')
    setValue('sell_price_per_unit', '')
    register('product_name').onChange({ target: { value: name } })
    try { const d = await packagingApi.list(name); setPackages(d) } catch { setPackages([]) }
  }
  function onPackageChange(variantName) {
    register('package_config').onChange({ target: { value: variantName } })
    const pkg = packages.find(p => p.variant_name === variantName)
    setSelectedPkg(pkg || null); setDiscount('')
    if (pkg) setValue('sell_price_per_unit', pkg.sell_price || '')
  }
  function onDiscountChange(val) {
    setDiscount(val)
    if (!selectedPkg) return
    const d = parseFloat(val) || 0
    const fillQty = parseFloat(selectedPkg.fill_quantity_kg) || 1
    const originalSell = parseFloat(selectedPkg.sell_price) || 0
    setValue('sell_price_per_unit', Math.round(Math.max(0, originalSell - d * fillQty) * 100) / 100)
  }
  async function openEdit(r) {
    setEditTarget(r)
    reset({ product_name: r.product_name, product_id: r.product_id || '', date: r.date, customer_name: r.customer_name, customer_phone: r.customer_phone || '', package_config: r.package_config || '', quantity_units: r.quantity_units, sell_price_per_unit: r.sell_price_per_unit, payment_status: r.payment_status || 'Paid', payment_mode: r.payment_mode || 'Cash', amount_received: r.amount_received || '', sale_type: r.sale_type || 'Commercial Sale', notes: r.notes || '' })
    try { const d = await packagingApi.list(r.product_name); setPackages(d); setSelectedPkg(d.find(p => p.variant_name === r.package_config) || null) } catch { setPackages([]) }
    setDiscount(''); setOpen(true)
  }
  function closeModal() {
    setOpen(false); setEditTarget(null); reset(DEFAULTS)
    setPackages([]); setSelectedPkg(null); setDiscount('')
    setCart([]); setItemProduct(''); setItemPackages([]); setItemPkgName('')
    setItemSelectedPkg(null); setItemQty(''); setItemPrice(''); setItemDiscount('')
  }
  function onSubmit(d) { editTarget ? updateMut.mutate(d) : saveCart(d) }

  const totalRev = rows.reduce((s, r) => s + (r.payment_status === 'Paid' ? parseFloat(r.total_value || 0) : 0), 0)
  const totalPend = rows.reduce((s, r) => s + parseFloat(r.balance_due || 0), 0)
  const totalUnits = rows.reduce((s, r) => s + parseFloat(r.quantity_units || 0), 0)
  const isPending = cartSaving || updateMut.isPending

  function toggleExpand(key) { setExpanded(prev => ({ ...prev, [key]: !prev[key] })) }

  return (
    <PageShell title="Sales" subtitle="Select product + package — sell price auto-calculated from packaging config"
      action={<button className="btn-primary" onClick={() => { setEditTarget(null); reset(DEFAULTS); setOpen(true) }}><Plus size={15} />Add Sale</button>}>

      <div className="filter-bar">
        <select className="input-base" style={{ maxWidth: 170 }} value={fp} onChange={e => setFp(e.target.value)}><option value="">All Products</option>{products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}</select>
        <select className="input-base" style={{ maxWidth: 170 }} value={fm} onChange={e => setFm(e.target.value)}><option value="">All Time</option>{months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
        <select className="input-base" style={{ maxWidth: 140 }} value={fs} onChange={e => setFs(e.target.value)}><option value="">All Status</option>{['Paid','Pending','Partial'].map(s => <option key={s}>{s}</option>)}</select>
        <select className="input-base" style={{ maxWidth: 150 }} value={ft} onChange={e => setFt(e.target.value)}><option value="">All Types</option>{['Commercial Sale','Gift','Personal Use','Barter'].map(t => <option key={t}>{t}</option>)}</select>
        <input className="input-base" style={{ maxWidth: 160 }} placeholder="Search customer..." value={fc} onChange={e => setFc(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <KpiCard label="Revenue (Paid)" value={formatINR(totalRev)} accent="green" icon={IndianRupee} />
        <KpiCard label="Outstanding" value={formatINR(totalPend)} accent="red" icon={AlertCircle} />
        <KpiCard label="Units Sold" value={totalUnits} icon={Package} />
        <KpiCard label="Entries" value={rows.length} icon={Hash} />
      </div>

      {/* Grouped sales table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-12 gap-2 px-4 py-3 bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
          <div className="col-span-1"></div>
          <div className="col-span-1">Date</div>
          <div className="col-span-2">Customer</div>
          <div className="col-span-2">Products</div>
          <div className="col-span-1 text-right">Qty</div>
          <div className="col-span-1 text-right">Total</div>
          <div className="col-span-1 text-center">Status</div>
          <div className="col-span-1 text-center">Paid</div>
          <div className="col-span-2 text-right">Actions</div>
        </div>

        {isLoading && <div className="px-4 py-8 text-center text-gray-400">Loading...</div>}
        {!isLoading && grouped.length === 0 && <div className="px-4 py-8 text-center text-gray-400">No sales found. Add your first sale.</div>}

        {grouped.map((group, gi) => {
          const gKey = group.order_id || `${group.items[0]?.product_name}_${group.items[0]?.id}` || gi
          const isOpen = !!expanded[gKey]
          const isMulti = group.items.length > 1
          const allPaid = group.items.every(r => r.payment_status === 'Paid')

          return (
            <div key={gKey} className="border-b border-gray-50 last:border-b-0">
              {/* Collapsed row */}
              <div
                className={`grid grid-cols-12 gap-2 px-4 py-3 items-center hover:bg-gray-50 transition-colors ${isMulti ? 'cursor-pointer' : ''}`}
                onClick={() => isMulti && toggleExpand(gKey)}
              >
                <div className="col-span-1 flex items-center gap-1">
                  {isMulti ? (
                    <span className="text-gray-400">
                      {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </span>
                  ) : <span className="w-4" />}
                  {isMulti && <span className="text-xs font-medium text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">{group.items.length}</span>}
                </div>
                <div className="col-span-1 text-xs text-gray-500">{group.date}</div>
                <div className="col-span-2">
                  <div className="font-medium text-sm text-gray-800">{group.customer_name}</div>
                  {group.items[0]?.customer_phone && <div className="text-xs text-gray-400">{group.items[0].customer_phone}</div>}
                </div>
                <div className="col-span-2 text-sm text-gray-600 truncate">{group.productSummary}</div>
                <div className="col-span-1 text-right text-sm font-medium">{group.totalQty}</div>
                <div className="col-span-1 text-right text-sm font-bold text-gray-800">{formatINR(group.totalValue)}</div>
                <div className="col-span-1 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_CLS[group.payment_status] || 'bg-gray-50 text-gray-600 border-gray-200'}`}>
                    {group.payment_status}
                  </span>
                </div>
                <div className="col-span-1 text-center" onClick={e => e.stopPropagation()}>
                  {allPaid ? (
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-emerald-600"><Check size={14} /></span>
                  ) : (
                    <button
                      className="inline-flex items-center justify-center w-6 h-6 rounded-full border-2 border-gray-300 hover:border-emerald-400 hover:bg-emerald-50 transition-all"
                      title="Mark all as Paid"
                      onClick={() => setPaidConfirm(isMulti
                        ? { type: 'group', group, label: `${group.customer_name} — ${formatINR(group.totalValue)}` }
                        : { type: 'single', name: group.items[0].product_name, id: group.items[0].id, label: `${group.customer_name} — ${formatINR(group.totalValue)}` }
                      )}
                    />
                  )}
                </div>
                <div className="col-span-2 text-right flex justify-end gap-1" onClick={e => e.stopPropagation()}>
                  {!isMulti && (
                    <>
                      <button className="btn-ghost p-1" onClick={() => openEdit(group.items[0])}><Pencil size={12} /></button>
                      <button className="btn-danger" onClick={() => setDeleteTarget({ name: group.items[0].product_name, id: group.items[0].id, label: `${group.customer_name} — ${formatINR(group.totalValue)}` })}><Trash2 size={12} /></button>
                    </>
                  )}
                  {isMulti && group.totalBalance > 0 && (
                    <span className="text-xs text-amber-600 font-medium">Bal: {formatINR(group.totalBalance)}</span>
                  )}
                </div>
              </div>

              {/* Expanded items */}
              {isMulti && isOpen && (
                <div className="bg-gray-50/50 border-t border-gray-100">
                  {group.items.map(item => (
                    <div key={`${item.product_name}_${item.id}`} className="grid grid-cols-12 gap-2 px-4 py-2 items-center border-b border-gray-100 last:border-b-0 ml-6">
                      <div className="col-span-1"></div>
                      <div className="col-span-1 text-xs text-gray-400">{item.date}</div>
                      <div className="col-span-2 text-sm text-gray-600">{item.product_name}</div>
                      <div className="col-span-2 text-xs text-gray-400">{item.package_config || '—'}</div>
                      <div className="col-span-1 text-right text-sm">{item.quantity_units} × {formatINR(item.sell_price_per_unit)}</div>
                      <div className="col-span-1 text-right text-sm font-semibold">{formatINR(item.total_value)}</div>
                      <div className="col-span-1 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_CLS[item.payment_status] || ''}`}>
                          {item.payment_status}
                        </span>
                      </div>
                      <div className="col-span-1 text-center">
                        {item.payment_status === 'Paid' ? (
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-600"><Check size={12} /></span>
                        ) : (
                          <button
                            className="inline-flex items-center justify-center w-5 h-5 rounded-full border-2 border-gray-300 hover:border-emerald-400 hover:bg-emerald-50 transition-all"
                            title="Mark as Paid"
                            onClick={() => setPaidConfirm({ type: 'single', name: item.product_name, id: item.id, label: `${item.product_name} — ${formatINR(item.total_value)}` })}
                          />
                        )}
                      </div>
                      <div className="col-span-2 text-right flex justify-end gap-1">
                        <button className="btn-ghost p-1" onClick={() => openEdit(item)}><Pencil size={12} /></button>
                        <button className="btn-danger" onClick={() => setDeleteTarget({ name: item.product_name, id: item.id, label: `${item.product_name} — ${formatINR(item.total_value)}` })}><Trash2 size={12} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Modal */}
      <Modal open={open} onClose={closeModal} title={editTarget ? 'Edit Sale Entry' : 'Add Sale — Multi-Product Cart'} width={680}
        footer={<><button className="btn-secondary" onClick={closeModal}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit(onSubmit)} disabled={isPending}>
            {isPending ? 'Saving...' : editTarget ? 'Update Sale' : `Save ${cart.length} Item${cart.length !== 1 ? 's' : ''}`}</button></>}>

        {editTarget ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-base">Product *</label>
              <select className="input-base" {...register('product_name', { required: true })} disabled onChange={e => onProductChange(e.target.value)}>
                <option value="">Select...</option>{products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
              </select>
            </div>
            <div><label className="label-base">Date *</label><input className="input-base" type="date" {...register('date', { required: true })} /></div>
            <div><label className="label-base">Customer Name *</label><input className="input-base" placeholder="e.g. Kushal Da" {...register('customer_name', { required: true })} /></div>
            <div><label className="label-base">Phone</label><input className="input-base" placeholder="+91 98xxx" {...register('customer_phone')} /></div>
            <div className="col-span-2 rounded-lg p-3 bg-blue-50 border border-blue-100">
              <label className="label-base text-blue-700">Package Config</label>
              <select className="input-base" {...register('package_config')} onChange={e => onPackageChange(e.target.value)}>
                <option value="">Select package...</option>
                {packages.map(p => <option key={p.id} value={p.variant_name}>{p.variant_name} — Cost: {formatINR(p.total_cost_per_unit)}, Sell: {formatINR(p.sell_price)}</option>)}
              </select>
            </div>
            <div><label className="label-base">Sale Type</label><select className="input-base" {...register('sale_type')}>{['Commercial Sale','Gift','Personal Use','Barter'].map(t => <option key={t}>{t}</option>)}</select></div>
            <div><label className="label-base">Quantity (units) *</label><input className="input-base" type="number" {...register('quantity_units', { required: true })} /></div>
            <div className="col-span-2 rounded-lg p-3 bg-emerald-50 border border-emerald-100">
              <label className="label-base text-emerald-700">Sell Price/Unit (₹) *</label>
              <input className="input-base bg-white" type="number" {...register('sell_price_per_unit', { required: true })} />
            </div>
            {selectedPkg && (
              <div className="col-span-2 rounded-lg p-3 bg-amber-50 border border-amber-100">
                <label className="label-base text-amber-700">Wholesale Discount per kg/lt/piece (₹)</label>
                <input className="input-base bg-white" type="number" value={discount} onChange={e => onDiscountChange(e.target.value)} />
                {discount && parseFloat(discount) > 0 && (
                  <p className="text-xs mt-1.5 text-amber-700 font-medium">
                    Original: {formatINR(selectedPkg.sell_price)}/pkg → Minus ₹{discount} × {selectedPkg.fill_quantity_kg} = −{formatINR(parseFloat(discount) * parseFloat(selectedPkg.fill_quantity_kg || 1))}/pkg → New: {formatINR(watch('sell_price_per_unit'))}/pkg
                  </p>
                )}
              </div>
            )}
            {qty > 0 && price > 0 && <div className="col-span-2 rounded-lg px-4 py-2.5 bg-gray-50 border border-gray-200"><span className="text-sm font-semibold text-gray-800">Total: {formatINR(qty * price)}</span></div>}
            <div>
              <label className="label-base">Payment Status</label>
              <div className="flex gap-1 mt-1">
                {['Paid', 'Pending', 'Partial'].map(s => (
                  <label key={s} className={`flex-1 flex items-center justify-center px-3 py-2 rounded-lg border text-sm font-medium cursor-pointer transition-all ${payStatus === s ? s === 'Paid' ? 'bg-emerald-50 border-emerald-400 text-emerald-700' : s === 'Pending' ? 'bg-red-50 border-red-400 text-red-700' : 'bg-amber-50 border-amber-400 text-amber-700' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                    <input type="radio" value={s} {...register('payment_status')} className="sr-only" />{s}
                  </label>
                ))}
              </div>
            </div>
            <div><label className="label-base">Payment Mode</label><select className="input-base" {...register('payment_mode')}>{['Cash','UPI','Bank Transfer'].map(m => <option key={m}>{m}</option>)}</select></div>
            {payStatus === 'Partial' && <div className="col-span-2"><label className="label-base">Amount Received (₹)</label><input className="input-base" type="number" {...register('amount_received')} /></div>}
            <div className="col-span-2"><label className="label-base">Notes</label><textarea className="input-base" rows={2} {...register('notes')} /></div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label-base">Customer Name *</label><input className="input-base" placeholder="e.g. Kushal Da" {...register('customer_name', { required: true })} /></div>
              <div><label className="label-base">Phone</label><input className="input-base" placeholder="+91 98xxx" {...register('customer_phone')} /></div>
              <div><label className="label-base">Date *</label><input className="input-base" type="date" {...register('date', { required: true })} /></div>
              <div><label className="label-base">Sale Type</label><select className="input-base" {...register('sale_type')}>{['Commercial Sale','Gift','Personal Use','Barter'].map(t => <option key={t}>{t}</option>)}</select></div>
            </div>

            <div className="rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/50 p-4">
              <div className="flex items-center gap-2 mb-3">
                <ShoppingCart size={16} className="text-blue-600" />
                <span className="text-sm font-semibold text-blue-700">Add Items to Cart</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label-base text-xs">Product *</label>
                  <select className="input-base text-sm" value={itemProduct} onChange={e => onItemProductChange(e.target.value)}>
                    <option value="">Select product...</option>
                    {products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label-base text-xs">Package Config</label>
                  <select className="input-base text-sm" value={itemPkgName} onChange={e => onItemPkgChange(e.target.value)}>
                    <option value="">Select package...</option>
                    {itemPackages.map(p => <option key={p.id} value={p.variant_name}>{p.variant_name} — {formatINR(p.sell_price)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label-base text-xs">Quantity *</label>
                  <input className="input-base text-sm" type="number" placeholder="e.g. 5" value={itemQty} onChange={e => setItemQty(e.target.value)} />
                </div>
                <div>
                  <label className="label-base text-xs">Sell Price/Unit (₹) *</label>
                  <input className="input-base text-sm" type="number" placeholder="Auto from package" value={itemPrice} onChange={e => setItemPrice(e.target.value)} />
                </div>
                {itemSelectedPkg && (
                  <div className="col-span-2">
                    <label className="label-base text-xs text-amber-700">Wholesale Discount per kg/lt/piece (₹)</label>
                    <div className="flex gap-2 items-center">
                      <input className="input-base text-sm flex-1" type="number" placeholder="e.g. 100" value={itemDiscount} onChange={e => onItemDiscountChange(e.target.value)} />
                      {itemDiscount && parseFloat(itemDiscount) > 0 && (
                        <span className="text-xs text-amber-700 whitespace-nowrap">−₹{(parseFloat(itemDiscount) * parseFloat(itemSelectedPkg.fill_quantity_kg || 1)).toFixed(0)}/pkg → {formatINR(itemPrice)}/pkg</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {itemProduct && itemQty && itemPrice && (
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-blue-200">
                  <span className="text-sm text-blue-700">Subtotal: <strong>{formatINR(parseFloat(itemQty) * parseFloat(itemPrice))}</strong></span>
                  <button type="button" className="btn-primary text-sm px-4 py-1.5" onClick={addToCart}><Plus size={14} /> Add to Cart</button>
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div className="rounded-xl border border-gray-200 overflow-hidden">
                <div className="bg-gray-50 px-4 py-2 flex items-center justify-between border-b border-gray-200">
                  <span className="text-sm font-semibold text-gray-700"><ShoppingCart size={14} className="inline mr-1.5" />{cart.length} item{cart.length !== 1 ? 's' : ''}</span>
                  <span className="text-sm font-bold text-gray-900">Grand Total: {formatINR(cartTotal)}</span>
                </div>
                <div className="divide-y divide-gray-100">
                  {cart.map(item => (
                    <div key={item.key} className="px-4 py-2.5 flex items-center justify-between hover:bg-gray-50">
                      <div className="flex-1">
                        <span className="font-medium text-sm text-gray-800">{item.product_name}</span>
                        {item.package_config && <span className="text-xs text-gray-400 ml-2">({item.package_config})</span>}
                      </div>
                      <div className="flex items-center gap-4 text-sm">
                        <span className="text-gray-500">{item.quantity_units} × {formatINR(item.sell_price_per_unit)}</span>
                        <span className="font-semibold text-gray-800 w-20 text-right">{formatINR(item.total)}</span>
                        <button type="button" className="text-red-400 hover:text-red-600 p-1" onClick={() => removeFromCart(item.key)}><Trash2 size={14} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-200">
              <div>
                <label className="label-base">Payment Status</label>
                <div className="flex gap-1 mt-1">
                  {['Paid', 'Pending', 'Partial'].map(s => (
                    <label key={s} className={`flex-1 flex items-center justify-center px-3 py-2 rounded-lg border text-sm font-medium cursor-pointer transition-all ${payStatus === s ? s === 'Paid' ? 'bg-emerald-50 border-emerald-400 text-emerald-700' : s === 'Pending' ? 'bg-red-50 border-red-400 text-red-700' : 'bg-amber-50 border-amber-400 text-amber-700' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                      <input type="radio" value={s} {...register('payment_status')} className="sr-only" />{s}
                    </label>
                  ))}
                </div>
              </div>
              <div><label className="label-base">Payment Mode</label><select className="input-base" {...register('payment_mode')}>{['Cash','UPI','Bank Transfer'].map(m => <option key={m}>{m}</option>)}</select></div>
              {payStatus === 'Partial' && <div className="col-span-2"><label className="label-base">Amount Received (₹)</label><input className="input-base" type="number" {...register('amount_received')} /></div>}
              <div className="col-span-2"><label className="label-base">Notes</label><textarea className="input-base" rows={2} {...register('notes')} /></div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={() => deleteMut.mutate({ name: deleteTarget.name, id: deleteTarget.id })} title="Delete sale entry?" description={`Remove "${deleteTarget?.label}" from records.`} />

      <ConfirmDialog
        open={!!paidConfirm}
        onClose={() => setPaidConfirm(null)}
        onConfirm={() => {
          if (paidConfirm.type === 'group') markGroupPaid(paidConfirm.group)
          else markPaidMut.mutate({ name: paidConfirm.name, id: paidConfirm.id })
          setPaidConfirm(null)
        }}
        title="Confirm payment received"
        description={`Has the full payment been received for "${paidConfirm?.label}"? This will mark the entry as Paid and clear any outstanding balance.`}
        confirmLabel="Yes, Payment Received"
        variant="success"
      />
    </PageShell>
  )
}
