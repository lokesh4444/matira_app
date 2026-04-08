import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { purchasesApi, productsApi } from '../lib/api'
import { formatINR, today, getMonths } from '../lib/utils'
import { useToast } from '../context/ToastContext'
import PageShell from '../components/PageShell'
import Modal from '../components/Modal'
import KpiCard from '../components/KpiCard'
import DataTable from '../components/DataTable'
import ConfirmDialog from '../components/ConfirmDialog'
import { Plus, Trash2, IndianRupee, Hash, TrendingUp, Warehouse, Pencil } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

const DEFAULTS = { product_name: '', product_id: '', date: today(), vendor: '', quantity: '', unit: 'kg', total_amount: '', sell_price_per_unit: '', item_description: '', payment_mode: 'Cash', notes: '' }

export default function Purchases() {
  const toast = useToast()
  const qc = useQueryClient()
  const [searchParams] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [fp, setFp] = useState(searchParams.get('product') || '')
  const [fm, setFm] = useState('')
  const [fv, setFv] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const { register, handleSubmit, reset, watch, setValue } = useForm({ defaultValues: DEFAULTS })
  const qty = parseFloat(watch('quantity')) || 0
  const total = parseFloat(watch('total_amount')) || 0
  const sellPrice = parseFloat(watch('sell_price_per_unit')) || 0
  const months = getMonths()

  const { data: products = [] } = useQuery({ queryKey: ['products'], queryFn: productsApi.list })

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['purchases', fp, fm, fv],
    queryFn: async () => {
      const params = { ...(fm && { month: fm }), ...(fv && { vendor: fv }) }
      const data = fp
        ? await purchasesApi.list(fp, params)
        : await purchasesApi.listAll(params)
      return data.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    },
    enabled: fp ? true : products.length > 0,
  })

  const createMut = useMutation({
    mutationFn: d => purchasesApi.create({ ...d, quantity: +d.quantity, total_amount: +d.total_amount, sell_price_per_unit: +d.sell_price_per_unit }),
    onSuccess: (r) => { toast(`Purchase saved — ₹${r.per_unit_cost}/unit`); qc.invalidateQueries({ queryKey: ['purchases'] }); closeModal() },
    onError: e => toast(e.message, 'error'),
  })

  const updateMut = useMutation({
    mutationFn: d => purchasesApi.update(editTarget.product_name, editTarget.id, { ...d, quantity: +d.quantity, total_amount: +d.total_amount, sell_price_per_unit: +d.sell_price_per_unit }),
    onSuccess: () => { toast('Purchase updated'); qc.invalidateQueries({ queryKey: ['purchases'] }); closeModal() },
    onError: e => toast(e.message, 'error'),
  })

  const deleteMut = useMutation({
    mutationFn: ({ name, id }) => purchasesApi.remove(name, id),
    onSuccess: () => { toast('Entry deleted'); qc.invalidateQueries({ queryKey: ['purchases'] }) },
    onError: e => toast(e.message, 'error'),
  })

  function openEdit(r) {
    setEditTarget(r)
    reset({
      product_name: r.product_name, product_id: r.product_id || '', date: r.date, vendor: r.vendor,
      quantity: r.quantity, unit: r.unit || 'kg', total_amount: r.total_amount,
      sell_price_per_unit: r.sell_price_per_unit || '', item_description: r.item_description || '',
      payment_mode: r.payment_mode || 'Cash', notes: r.notes || ''
    })
    setOpen(true)
  }

  function closeModal() { setOpen(false); setEditTarget(null); reset(DEFAULTS) }

  function onSubmit(d) {
    if (editTarget) updateMut.mutate(d)
    else createMut.mutate(d)
  }

  const totalSpent = rows.reduce((s, r) => s + parseFloat(r.total_amount || 0), 0)
  const totalQty = rows.reduce((s, r) => s + parseFloat(r.quantity || 0), 0)
  const avgCost = totalQty > 0 ? totalSpent / totalQty : 0
  const isPending = createMut.isPending || updateMut.isPending

  const columns = [
    { key: 'date', label: 'Date', render: v => <span className="text-xs text-gray-500">{v}</span> },
    { key: 'product_name', label: 'Product', render: v => <span className="font-medium">{v}</span> },
    { key: 'vendor', label: 'Vendor' },
    { key: 'quantity', label: 'Qty', render: (v, r) => `${v} ${r.unit}` },
    { key: 'total_amount', label: 'Amount', render: v => <span className="font-semibold">{formatINR(v)}</span> },
    { key: 'per_unit_cost', label: 'Cost/Unit', render: v => <span className="font-semibold text-amber-600">{formatINR(v)}</span> },
    { key: 'sell_price_per_unit', label: 'Sell Price', render: v => v && parseFloat(v) > 0 ? <span className="font-semibold text-emerald-600">{formatINR(v)}</span> : <span className="text-gray-300">—</span> },
    { key: 'payment_mode', label: 'Payment', render: v => <span className="badge badge-gray">{v || 'Cash'}</span> },
    { key: 'id', label: '', sortable: false, render: (v, r) => (
      <div className="flex gap-1">
        <button className="btn-ghost p-1" onClick={() => openEdit(r)}><Pencil size={12} /></button>
        <button className="btn-danger" onClick={() => setDeleteTarget({ name: r.product_name, id: v, label: `${r.product_name} from ${r.vendor}` })}><Trash2 size={12} /></button>
      </div>
    )},
  ]

  return (
    <PageShell title="Purchases" subtitle="Buy raw materials, set purchase cost and sell price per unit"
      action={<button className="btn-primary" onClick={() => { setEditTarget(null); reset(DEFAULTS); setOpen(true) }}><Plus size={15} />Add Purchase</button>}>

      <div className="filter-bar">
        <select className="input-base" style={{ maxWidth: 200 }} value={fp} onChange={e => setFp(e.target.value)}>
          <option value="">All Products</option>
          {products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select>
        <select className="input-base" style={{ maxWidth: 200 }} value={fm} onChange={e => setFm(e.target.value)}>
          <option value="">All Time</option>
          {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
        <input className="input-base" style={{ maxWidth: 200 }} placeholder="Search vendor..." value={fv} onChange={e => setFv(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <KpiCard label="Total Spent" value={formatINR(totalSpent)} accent="orange" icon={IndianRupee} />
        <KpiCard label="Total Inventory" value={`${totalQty.toFixed(1)} units`} accent="blue" icon={Warehouse} />
        <KpiCard label="Avg Cost/Unit" value={formatINR(avgCost.toFixed(2))} icon={TrendingUp} />
        <KpiCard label="Entries" value={rows.length} icon={Hash} />
      </div>

      <DataTable columns={columns} rows={rows} loading={isLoading} emptyText="No purchases found. Add your first purchase to start tracking inventory." />

      <Modal open={open} onClose={closeModal} title={editTarget ? 'Edit Purchase Entry' : 'Add Purchase Entry'} width={600}
        footer={<><button className="btn-secondary" onClick={closeModal}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit(onSubmit)} disabled={isPending}>
            {isPending ? 'Saving...' : editTarget ? 'Update Purchase' : 'Save Purchase'}</button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label-base">Product *</label>
            <select className="input-base" {...register('product_name', { required: true })} disabled={!!editTarget}
              onChange={e => { const p = products.find(x => x.name === e.target.value); setValue('product_id', p?.id || ''); setValue('unit', p?.unit || 'kg'); register('product_name').onChange(e) }}>
              <option value="">Select product...</option>
              {products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
            </select>
          </div>
          <div><label className="label-base">Date *</label><input className="input-base" type="date" {...register('date', { required: true })} /></div>
          <div><label className="label-base">Vendor *</label><input className="input-base" placeholder="Supplier name" {...register('vendor', { required: true })} /></div>
          <div>
            <label className="label-base">Payment Mode</label>
            <select className="input-base" {...register('payment_mode')}>{['Cash','UPI','Bank Transfer'].map(m => <option key={m}>{m}</option>)}</select>
          </div>
          <div><label className="label-base">Quantity *</label><input className="input-base" type="number" placeholder="e.g. 20" {...register('quantity', { required: true })} /></div>
          <div>
            <label className="label-base">Unit</label>
            <select className="input-base" {...register('unit')}>{['kg','litre','piece'].map(u => <option key={u}>{u}</option>)}</select>
          </div>
          <div className="col-span-2">
            <label className="label-base">Total Amount Paid (₹) *</label>
            <input className="input-base" type="number" placeholder="e.g. 14000" {...register('total_amount', { required: true })} />
            {qty > 0 && total > 0 && (
              <p className="text-xs mt-1.5 font-semibold text-amber-600">Purchase cost per unit: {formatINR((total / qty).toFixed(2))}</p>
            )}
          </div>

          <div className="col-span-2 rounded-lg p-3 bg-emerald-50 border border-emerald-100">
            <label className="label-base text-emerald-700">Sell Price per Unit (₹) — your intended selling price for this raw material</label>
            <input className="input-base" type="number" placeholder="e.g. 1100" {...register('sell_price_per_unit')} />
            {qty > 0 && total > 0 && sellPrice > 0 && (
              <p className="text-xs mt-1.5 font-semibold text-emerald-700">
                Raw margin: {formatINR(sellPrice - (total / qty))} per unit ({((sellPrice - (total / qty)) / sellPrice * 100).toFixed(1)}%)
              </p>
            )}
          </div>

          <div className="col-span-2"><label className="label-base">Item Description</label>
            <input className="input-base" placeholder="e.g. black mustard seed, raw gur batch 3" {...register('item_description')} /></div>
          <div className="col-span-2"><label className="label-base">Notes</label>
            <textarea className="input-base" rows={2} {...register('notes')} /></div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteMut.mutate({ name: deleteTarget.name, id: deleteTarget.id })}
        title="Delete purchase entry?"
        description={`Remove "${deleteTarget?.label}" from records.`}
      />
    </PageShell>
  )
}
