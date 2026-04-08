import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { productsApi } from '../lib/api'
import { useToast } from '../context/ToastContext'
import PageShell from '../components/PageShell'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import { Plus, ShoppingCart, Tag, DollarSign, Gift, Trash2, Package, Search, Pencil } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'

const DEFAULTS = { name: '', category: 'Dairy', unit: 'kg', containers: '', notes: '' }

export default function Products() {
  const toast = useToast()
  const nav = useNavigate()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [search, setSearch] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const { register, handleSubmit, reset, formState: { errors } } = useForm({ defaultValues: DEFAULTS })

  const { data: products = [], isLoading } = useQuery({ queryKey: ['products'], queryFn: productsApi.list })

  const filtered = products.filter(p =>
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    p.category?.toLowerCase().includes(search.toLowerCase())
  )

  const createMut = useMutation({
    mutationFn: productsApi.create,
    onSuccess: (_, v) => { toast(`${v.name} added`); qc.invalidateQueries({ queryKey: ['products'] }); closeModal() },
    onError: e => toast(e.message, 'error'),
  })

  const updateMut = useMutation({
    mutationFn: (d) => productsApi.update(editTarget.id, d),
    onSuccess: () => { toast('Product updated'); qc.invalidateQueries({ queryKey: ['products'] }); closeModal() },
    onError: e => toast(e.message, 'error'),
  })

  const deleteMut = useMutation({
    mutationFn: productsApi.remove,
    onSuccess: () => { toast('Product deleted'); qc.invalidateQueries({ queryKey: ['products'] }) },
    onError: e => toast(e.message, 'error'),
  })

  function openEdit(p) {
    setEditTarget(p)
    reset({ name: p.name, category: p.category, unit: p.unit, containers: p.containers || '', notes: p.notes || '' })
    setOpen(true)
  }

  function closeModal() { setOpen(false); setEditTarget(null); reset(DEFAULTS) }

  function onSubmit(d) {
    if (editTarget) updateMut.mutate(d)
    else createMut.mutate(d)
  }

  const CAT_COLORS = { Dairy: 'badge-green', Oil: 'badge-orange', Sweetener: 'badge-blue', Other: 'badge-gray' }
  const isPending = createMut.isPending || updateMut.isPending

  return (
    <PageShell
      title="Products"
      subtitle="Your product catalogue — add products here, then record purchases and set prices"
      action={<button className="btn-primary" onClick={() => { setEditTarget(null); reset(DEFAULTS); setOpen(true) }}><Plus size={15} />Add Product</button>}
    >
      <div className="mb-5">
        <div className="relative max-w-xs">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input-base pl-9" placeholder="Search products..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1,2,3].map(i => <div key={i} className="card h-44 animate-pulse bg-gray-50" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card py-20 text-center">
          <Package size={40} className="mx-auto mb-3 text-gray-300" />
          <p className="text-sm text-gray-400 mb-4">{search ? 'No matching products.' : 'No products yet. Add your first product to get started.'}</p>
          {!search && <button className="btn-primary" onClick={() => setOpen(true)}><Plus size={14} />Add Product</button>}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p, i) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className="card overflow-hidden group"
            >
              <div className="p-5">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
                      <span className="text-emerald-700 font-bold text-sm">{p.name?.charAt(0)}</span>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">{p.name}</h3>
                      <p className="text-xs text-gray-400">per {p.unit} · {p.id}</p>
                    </div>
                  </div>
                  <span className={`badge ${CAT_COLORS[p.category] || 'badge-gray'}`}>{p.category}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div className="rounded-lg px-3 py-2 bg-gray-50">
                    <div className="text-[10px] font-medium text-gray-400 uppercase tracking-wide">Unit</div>
                    <div className="text-xs font-semibold text-gray-700 mt-0.5">{p.unit}</div>
                  </div>
                  <div className="rounded-lg px-3 py-2 bg-gray-50">
                    <div className="text-[10px] font-medium text-gray-400 uppercase tracking-wide">Containers</div>
                    <div className="text-xs font-semibold text-gray-700 mt-0.5">{p.containers || '—'}</div>
                  </div>
                </div>
                {p.notes && (
                  <p className="text-xs text-gray-400 mb-4 line-clamp-2">{p.notes}</p>
                )}

                <div className="flex items-center gap-1 flex-wrap pt-3 border-t border-gray-100">
                  {[['Purchases', ShoppingCart, '/purchases'], ['Packaging', Tag, '/packaging'], ['Sales', DollarSign, '/sales'], ['Gifting', Gift, '/gifting']].map(([l, Icon, path]) => (
                    <button key={l} className="btn-ghost text-xs px-2 py-1 gap-1" onClick={() => nav(`${path}?product=${encodeURIComponent(p.name)}`)}>
                      <Icon size={11} />{l}
                    </button>
                  ))}
                  <button className="btn-ghost text-xs px-2 py-1 gap-1 ml-auto" onClick={() => openEdit(p)}><Pencil size={12} /></button>
                  <button className="btn-danger" onClick={() => setDeleteTarget(p)}><Trash2 size={12} /></button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={closeModal} title={editTarget ? 'Edit Product' : 'Add New Product'}
        footer={<><button className="btn-secondary" onClick={closeModal}>Cancel</button>
          <button className="btn-primary" onClick={handleSubmit(onSubmit)} disabled={isPending}>
            {isPending ? 'Saving...' : editTarget ? 'Update Product' : 'Add Product'}</button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="label-base">Product Name *</label>
            <input className="input-base" placeholder="e.g. Desi Ghee" {...register('name', { required: true })} />
            {errors.name && <p className="text-red-500 text-xs mt-1">Required</p>}
          </div>
          <div>
            <label className="label-base">Category</label>
            <select className="input-base" {...register('category')}>{['Dairy','Oil','Sweetener','Other'].map(c => <option key={c}>{c}</option>)}</select>
          </div>
          <div>
            <label className="label-base">Unit</label>
            <select className="input-base" {...register('unit')}>{['kg','litre','piece'].map(u => <option key={u}>{u}</option>)}</select>
          </div>
          <div className="col-span-2">
            <label className="label-base">Containers Used</label>
            <input className="input-base" placeholder="e.g. 250ml, 500ml jars" {...register('containers')} />
          </div>
          <div className="col-span-2">
            <label className="label-base">Notes</label>
            <textarea className="input-base" rows={2} {...register('notes')} />
          </div>
          {!editTarget && (
            <div className="col-span-2 rounded-lg px-4 py-3 bg-blue-50 border border-blue-100">
              <p className="text-xs text-blue-700">After adding, go to <strong>Purchases</strong> to record raw material buys and set your sell price.</p>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteMut.mutate(deleteTarget.id)}
        title={`Delete "${deleteTarget?.name}"?`}
        description="This removes the product from your catalogue. Associated data remains in Google Sheets."
      />
    </PageShell>
  )
}
