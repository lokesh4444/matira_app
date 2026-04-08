import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { giftingApi, productsApi, packagingApi } from '../lib/api'
import { formatINR, today, getMonths } from '../lib/utils'
import { useToast } from '../context/ToastContext'
import PageShell from '../components/PageShell'
import Modal from '../components/Modal'
import KpiCard from '../components/KpiCard'
import DataTable from '../components/DataTable'
import ConfirmDialog from '../components/ConfirmDialog'
import { Plus, Trash2, Gift, Hash, IndianRupee, Pencil } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

const DEFAULTS = { product_name: '', product_id: '', date: today(), recipient: '', relationship: 'Family', package_config: '', quantity: '', sell_price_ref: '', occasion: '', notes: '' }

export default function Gifting() {
  const toast = useToast()
  const qc = useQueryClient()
  const [searchParams] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [fp, setFp] = useState(searchParams.get('product') || '')
  const [fm, setFm] = useState(''); const [fr, setFr] = useState('')
  const [packages, setPackages] = useState([])
  const [deleteTarget, setDeleteTarget] = useState(null)
  const { register, handleSubmit, reset, watch, setValue } = useForm({ defaultValues: DEFAULTS })
  const qty = parseFloat(watch('quantity')) || 0
  const ref = parseFloat(watch('sell_price_ref')) || 0
  const months = getMonths()

  const { data: products = [] } = useQuery({ queryKey: ['products'], queryFn: productsApi.list })

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['gifting', fp, fm, fr],
    queryFn: async () => {
      const params = { ...(fm && { month: fm }) }
      let data = fp
        ? await giftingApi.list(fp, params)
        : await giftingApi.listAll(params)
      if (fr) data = data.filter(r => r.recipient?.toLowerCase().includes(fr.toLowerCase()))
      return data.sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    },
    enabled: fp ? true : products.length > 0,
  })

  const createMut = useMutation({
    mutationFn: d => giftingApi.create({ ...d, quantity: +d.quantity, sell_price_ref: +d.sell_price_ref }),
    onSuccess: r => { toast(`Gift recorded — Est. value: ${formatINR(r.estimated_value)}`); qc.invalidateQueries({ queryKey: ['gifting'] }); closeModal() },
    onError: e => toast(e.message, 'error'),
  })

  const updateMut = useMutation({
    mutationFn: d => giftingApi.update(editTarget.product_name, editTarget.id, { ...d, quantity: +d.quantity, sell_price_ref: +d.sell_price_ref }),
    onSuccess: () => { toast('Entry updated'); qc.invalidateQueries({ queryKey: ['gifting'] }); closeModal() },
    onError: e => toast(e.message, 'error'),
  })

  const deleteMut = useMutation({
    mutationFn: ({ name, id }) => giftingApi.remove(name, id),
    onSuccess: () => { toast('Deleted'); qc.invalidateQueries({ queryKey: ['gifting'] }) },
    onError: e => toast(e.message, 'error'),
  })

  async function onProductChange(name) {
    const p = products.find(x => x.name === name)
    setValue('product_id', p?.id || ''); setValue('sell_price_ref', '')
    register('product_name').onChange({ target: { value: name } })
    try { const d = await packagingApi.list(name); setPackages(d) } catch { setPackages([]) }
  }

  async function openEdit(r) {
    setEditTarget(r)
    reset({
      product_name: r.product_name, product_id: r.product_id || '', date: r.date,
      recipient: r.recipient, relationship: r.relationship || 'Family',
      package_config: r.package_config || '', quantity: r.quantity,
      sell_price_ref: '', occasion: r.occasion || '', notes: r.notes || ''
    })
    try { const d = await packagingApi.list(r.product_name); setPackages(d) } catch { setPackages([]) }
    setOpen(true)
  }

  function closeModal() { setOpen(false); setEditTarget(null); reset(DEFAULTS); setPackages([]) }

  function onSubmit(d) {
    if (editTarget) updateMut.mutate(d)
    else createMut.mutate(d)
  }

  const totalValue = rows.reduce((s, r) => s + parseFloat(r.estimated_value || 0), 0)
  const totalQty = rows.reduce((s, r) => s + parseFloat(r.quantity || 0), 0)
  const isPending = createMut.isPending || updateMut.isPending

  const columns = [
    { key: 'date', label: 'Date', render: v => <span className="text-xs text-gray-500">{v}</span> },
    { key: 'recipient', label: 'Recipient', render: v => <span className="font-medium">{v}</span> },
    { key: 'relationship', label: 'Relationship', render: v => <span className="badge badge-gray">{v || '—'}</span> },
    { key: 'product_name', label: 'Product' },
    { key: 'package_config', label: 'Package', render: v => <span className="text-xs text-gray-400">{v || '—'}</span> },
    { key: 'quantity', label: 'Qty' },
    { key: 'estimated_value', label: 'Est. Value', render: v => <span className="font-semibold text-amber-600">{formatINR(v)}</span> },
    { key: 'occasion', label: 'Occasion', render: v => <span className="text-xs text-gray-400">{v || '—'}</span> },
    { key: 'id', label: '', render: (v, r) => (
      <div className="flex gap-1">
        <button className="btn-ghost p-1" onClick={() => openEdit(r)}><Pencil size={12} /></button>
        <button className="btn-danger" onClick={() => setDeleteTarget({ name: r.product_name, id: v, label: `${r.recipient} — ${r.product_name}` })}><Trash2 size={12} /></button>
      </div>
    )},
  ]

  return (
    <PageShell title="Gifting" subtitle="Track gifts and personal use"
      action={<button className="btn-primary" onClick={() => { setEditTarget(null); reset(DEFAULTS); setOpen(true) }}><Plus size={15} />Add Entry</button>}>

      <div className="filter-bar">
        <select className="input-base" style={{ maxWidth: 200 }} value={fp} onChange={e => setFp(e.target.value)}><option value="">All Products</option>{products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}</select>
        <select className="input-base" style={{ maxWidth: 200 }} value={fm} onChange={e => setFm(e.target.value)}><option value="">All Time</option>{months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
        <input className="input-base" style={{ maxWidth: 180 }} placeholder="Search recipient..." value={fr} onChange={e => setFr(e.target.value)} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
        <KpiCard label="Total Value Given" value={formatINR(totalValue)} accent="orange" icon={IndianRupee} />
        <KpiCard label="Total Qty Gifted" value={totalQty.toFixed(1)} icon={Gift} />
        <KpiCard label="Entries" value={rows.length} icon={Hash} />
      </div>

      <DataTable columns={columns} rows={rows} loading={isLoading} emptyText="No gifting entries found." />

      <Modal open={open} onClose={closeModal} title={editTarget ? 'Edit Gift Entry' : 'Add Gift / Personal Use'}
        footer={<><button className="btn-secondary" onClick={closeModal}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit(onSubmit)} disabled={isPending}>
            {isPending ? 'Saving...' : editTarget ? 'Update Entry' : 'Save Entry'}</button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label-base">Product *</label>
            <select className="input-base" {...register('product_name', { required: true })} disabled={!!editTarget} onChange={e => onProductChange(e.target.value)}>
              <option value="">Select...</option>{products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
            </select>
          </div>
          <div><label className="label-base">Date *</label><input className="input-base" type="date" {...register('date', { required: true })} /></div>
          <div><label className="label-base">Recipient *</label><input className="input-base" placeholder="e.g. Maa, Kushal Da" {...register('recipient', { required: true })} /></div>
          <div>
            <label className="label-base">Relationship</label>
            <select className="input-base" {...register('relationship')}>{['Family','Friend','Business Contact','Gift to Vendor','Personal Use','Other'].map(r => <option key={r}>{r}</option>)}</select>
          </div>
          <div>
            <label className="label-base">Package Config</label>
            <select className="input-base" {...register('package_config')}>
              <option value="">Select...</option>{packages.map(p => <option key={p.id} value={p.variant_name}>{p.variant_name}</option>)}
            </select>
          </div>
          <div><label className="label-base">Quantity *</label><input className="input-base" type="number" step="0.1" placeholder="e.g. 1" {...register('quantity', { required: true })} /></div>
          <div className="col-span-2">
            <label className="label-base">Reference Sell Price/Unit (₹)</label>
            <input className="input-base" type="number" {...register('sell_price_ref')} />
            {qty > 0 && ref > 0 && (
              <p className="text-xs mt-1 font-semibold text-amber-600">Est. gifted value: {formatINR(qty * ref)}</p>
            )}
          </div>
          <div><label className="label-base">Occasion</label><input className="input-base" placeholder="e.g. Durga Puja" {...register('occasion')} /></div>
          <div><label className="label-base">Notes</label><textarea className="input-base" rows={2} {...register('notes')} /></div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteMut.mutate({ name: deleteTarget.name, id: deleteTarget.id })}
        title="Delete gift entry?"
        description={`Remove "${deleteTarget?.label}" from records.`}
      />
    </PageShell>
  )
}
