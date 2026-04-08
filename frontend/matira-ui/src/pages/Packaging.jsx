import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { packagingApi, productsApi, purchasesApi } from '../lib/api'
import { formatINR, marginClass, cn } from '../lib/utils'
import { useToast } from '../context/ToastContext'
import PageShell from '../components/PageShell'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import { Plus, Calculator, Pencil, Trash2 } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'

const CONTAINERS = {
  '250ml_pet_jar':      { label: '250 ml PET Jar',      price: 7.50 },
  '500ml_pet_jar':      { label: '500 ml PET Jar',      price: 12.00 },
  '900ml_pet_jar':      { label: '900 ml PET Jar',      price: 15.00 },
  '500ml_round_bottle': { label: '500 ml Round Bottle', price: 11.00 },
  'custom':             { label: 'Custom / Other',       price: 0 },
}
const STICKERS = {
  '450ml':        { label: '450 ml Sticker',        price: 5.00 },
  '950ml':        { label: '950 ml Sticker',        price: 5.00 },
  '180ml':        { label: '180 ml Sticker',        price: 4.00 },
  'round_logo':   { label: 'Round Logo Sticker',    price: 2.50 },
  '500ml_bottle': { label: '500 ml Bottle Sticker', price: 3.00 },
  'custom':       { label: 'Custom / Other',         price: 0 },
}

const INIT = { product_name: '', product_id: '', variant_name: '', container_type: '500ml_pet_jar', container_price: 12, container_custom_name: '', sticker_type: '450ml', sticker_price: 5, sticker_custom_name: '', hot_seal: false, fill_quantity_kg: '', purchase_cost_per_kg: '', sell_price: '', container_gst: true }

function calcCost(f) {
  const fillQty = parseFloat(f.fill_quantity_kg || 0)
  const rawPerKg = parseFloat(f.purchase_cost_per_kg || 0)
  const raw  = rawPerKg * fillQty
  const cont = parseFloat(f.container_price || 0) * (f.container_gst ? 1.18 : 1)
  const stk  = parseFloat(f.sticker_price || 0)
  const seal = f.hot_seal ? 1 : 0
  const total = raw + cont + stk + seal
  const sell  = parseFloat(f.sell_price || 0)
  const gross = sell - total
  return {
    raw: raw.toFixed(2), cont: cont.toFixed(2), stk: stk.toFixed(2), seal,
    total: total.toFixed(2), gross: gross.toFixed(2),
    margin: sell > 0 ? ((gross / sell) * 100).toFixed(1) : '0'
  }
}

export default function Packaging() {
  const toast = useToast()
  const qc = useQueryClient()
  const [searchParams] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [editTarget, setEditTarget] = useState(null)
  const [vp, setVp] = useState(searchParams.get('product') || '')
  const [form, setForm] = useState(INIT)
  const [inventoryInfo, setInventoryInfo] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const { data: products = [] } = useQuery({ queryKey: ['products'], queryFn: productsApi.list })

  const { data: configs = [], isLoading } = useQuery({
    queryKey: ['packaging', vp],
    queryFn: () => vp ? packagingApi.list(vp) : packagingApi.listAll(),
    enabled: vp ? true : products.length > 0,
  })

  function buildPayload() {
    return {
      product_id: form.product_id, product_name: form.product_name, variant_name: form.variant_name,
      container_type: form.container_type, sticker_type: form.sticker_type, hot_seal: form.hot_seal,
      fill_quantity_kg: +form.fill_quantity_kg, purchase_cost_per_kg: +form.purchase_cost_per_kg,
      sell_price: +form.sell_price, container_gst: form.container_gst,
      container_custom_name: form.container_type === 'custom' ? form.container_custom_name : '',
      sticker_custom_name: form.sticker_type === 'custom' ? form.sticker_custom_name : '',
      container_price_override: +form.container_price,
      sticker_price_override: +form.sticker_price,
    }
  }

  const createMut = useMutation({
    mutationFn: () => packagingApi.create(buildPayload()),
    onSuccess: () => { toast('Configuration saved'); qc.invalidateQueries({ queryKey: ['packaging'] }); closeModal() },
    onError: e => toast(e.message, 'error'),
  })

  const updateMut = useMutation({
    mutationFn: () => packagingApi.update(editTarget.product_name, editTarget.id, buildPayload()),
    onSuccess: () => { toast('Configuration updated'); qc.invalidateQueries({ queryKey: ['packaging'] }); closeModal() },
    onError: e => toast(e.message, 'error'),
  })

  const deleteMut = useMutation({
    mutationFn: ({ name, id }) => packagingApi.remove(name, id),
    onSuccess: () => { toast('Deleted'); qc.invalidateQueries({ queryKey: ['packaging'] }) },
    onError: e => toast(e.message, 'error'),
  })

  async function onProductChange(name) {
    const p = products.find(x => x.name === name)
    setForm(f => ({ ...f, product_name: name, product_id: p?.id || '', purchase_cost_per_kg: '', sell_price: '' }))
    setInventoryInfo(null)
    if (name) {
      try {
        const inv = await purchasesApi.inventory(name)
        setInventoryInfo(inv)
        if (inv.avg_cost_per_unit > 0) set('purchase_cost_per_kg', inv.avg_cost_per_unit)
        if (inv.latest_sell_price > 0) set('sell_price', inv.latest_sell_price)
      } catch {}
    }
  }

  function openEdit(c) {
    // Find container/sticker keys from label
    const cKey = Object.entries(CONTAINERS).find(([, v]) => v.label === c.container_type)?.[0] || 'custom'
    const sKey = Object.entries(STICKERS).find(([, v]) => v.label === c.sticker_type)?.[0] || 'custom'
    setEditTarget(c)
    setForm({
      product_name: c.product_name, product_id: c.product_id || '', variant_name: c.variant_name,
      container_type: cKey, container_price: parseFloat(c.container_price || 0),
      container_custom_name: cKey === 'custom' ? c.container_type : '',
      sticker_type: sKey, sticker_price: parseFloat(c.sticker_price || 0),
      sticker_custom_name: sKey === 'custom' ? c.sticker_type : '',
      hot_seal: c.hot_seal === 'Yes', fill_quantity_kg: c.fill_quantity_kg || '',
      purchase_cost_per_kg: '', sell_price: c.sell_price || '', container_gst: c.container_gst === 'Yes'
    })
    setInventoryInfo(null)
    // Fetch inventory to show info
    if (c.product_name) {
      purchasesApi.inventory(c.product_name).then(inv => {
        setInventoryInfo(inv)
        if (inv.avg_cost_per_unit > 0) set('purchase_cost_per_kg', inv.avg_cost_per_unit)
      }).catch(() => {})
    }
    setOpen(true)
  }

  function closeModal() { setOpen(false); setEditTarget(null); setForm(INIT); setInventoryInfo(null) }

  function onSubmit() {
    if (editTarget) updateMut.mutate()
    else createMut.mutate()
  }

  const cost = calcCost(form)
  const ready = form.purchase_cost_per_kg && form.fill_quantity_kg
  const isPending = createMut.isPending || updateMut.isPending

  return (
    <PageShell title="Packaging" subtitle="Configure package variants — costs auto-pulled from your purchases"
      action={<button className="btn-primary" onClick={() => { setEditTarget(null); setForm(INIT); setOpen(true) }}><Plus size={15} />New Config</button>}>

      <div className="filter-bar">
        <select className="input-base" style={{ maxWidth: 200 }} value={vp} onChange={e => setVp(e.target.value)}>
          <option value="">All Products</option>
          {products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{[1,2,3].map(i => <div key={i} className="card h-48 animate-pulse bg-gray-50" />)}</div>
      ) : configs.length === 0 ? (
        <div className="card p-16 text-center">
          <Calculator size={36} className="mx-auto mb-3 text-gray-300" />
          <p className="text-sm text-gray-400">No configurations yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {configs.map((c, i) => {
            const mp = parseFloat(c.margin_percent || 0)
            return (
              <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                className="card overflow-hidden">
                <div className="h-1" style={{ background: mp >= 30 ? '#059669' : mp >= 15 ? '#f59e0b' : '#ef4444' }} />
                <div className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="font-semibold text-sm text-gray-900">{c.variant_name}</div>
                      <div className="text-xs text-gray-400 mt-0.5">{c.product_name}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn('text-xs font-bold px-2 py-1 rounded-md', marginClass(mp))}>{mp}%</span>
                    </div>
                  </div>
                  <div className="space-y-0">
                    {[
                      ['Container', c.container_type], ['Sticker', c.sticker_type],
                      ['Fill Qty', `${c.fill_quantity_kg} kg`],
                      ['Cost/Unit', formatINR(c.total_cost_per_unit)],
                      ['Sell Price', formatINR(c.sell_price)],
                      ['Gross Margin', formatINR(c.gross_margin)]
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between text-xs py-1.5 border-b border-gray-50">
                        <span className="text-gray-400">{k}</span>
                        <span className="font-medium text-gray-700">{v}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-1 mt-3 pt-2 border-t border-gray-100">
                    <button className="btn-ghost text-xs px-2 py-1 gap-1" onClick={() => openEdit(c)}><Pencil size={12} />Edit</button>
                    <button className="btn-danger ml-auto" onClick={() => setDeleteTarget({ name: c.product_name, id: c.id, label: c.variant_name })}><Trash2 size={12} /></button>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* Modal */}
      <Modal open={open} onClose={closeModal} title={editTarget ? 'Edit Package Configuration' : 'New Package Configuration'} width={620}
        footer={<><button className="btn-secondary" onClick={closeModal}>Cancel</button>
          <button className="btn-primary" onClick={onSubmit} disabled={isPending}>
            {isPending ? 'Saving...' : editTarget ? 'Update Configuration' : 'Save Configuration'}</button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label-base">Product *</label>
            <select className="input-base" value={form.product_name} disabled={!!editTarget} onChange={e => onProductChange(e.target.value)}>
              <option value="">Select...</option>{products.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label-base">Variant Name *</label>
            <input className="input-base" placeholder="e.g. Ghee 500ml Jar" value={form.variant_name} onChange={e => set('variant_name', e.target.value)} />
          </div>
        </div>

        {/* Inventory info from purchases */}
        {inventoryInfo && (
          <div className="mt-3 rounded-lg p-3 bg-blue-50 border border-blue-100">
            <div className="text-xs font-semibold uppercase tracking-wider text-blue-600 mb-1">From Your Purchases</div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div><span className="text-blue-500">Inventory:</span> <span className="font-semibold text-blue-800">{inventoryInfo.total_qty} {inventoryInfo.unit || 'units'}</span></div>
              <div><span className="text-blue-500">Avg Cost:</span> <span className="font-semibold text-blue-800">{formatINR(inventoryInfo.avg_cost_per_unit)}/{inventoryInfo.unit || 'unit'}</span></div>
              <div><span className="text-blue-500">Sell Price:</span> <span className="font-semibold text-blue-800">{inventoryInfo.latest_sell_price > 0 ? formatINR(inventoryInfo.latest_sell_price) + '/' + (inventoryInfo.unit || 'unit') : 'Not set'}</span></div>
            </div>
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <label className="label-base">Purchase Cost/{inventoryInfo?.unit || 'unit'} (₹) — from purchases</label>
            <input className="input-base" type="number" placeholder="Auto-filled" value={form.purchase_cost_per_kg} onChange={e => set('purchase_cost_per_kg', e.target.value)} />
          </div>
          <div>
            <label className="label-base">Sell Price per Package (₹)</label>
            <input className="input-base" type="number" placeholder="Set the price you sell this package at" value={form.sell_price} onChange={e => set('sell_price', e.target.value)} />
            <p className="text-xs mt-1 text-gray-500">The price you charge customers for this packaged unit</p>
          </div>
        </div>

        {/* Container */}
        <div className="mt-3 rounded-lg p-3 bg-gray-50 border border-gray-100">
          <div className="section-title">Container</div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-base">Type</label>
              <select className="input-base" value={form.container_type} onChange={e => { set('container_type', e.target.value); set('container_price', CONTAINERS[e.target.value]?.price ?? 0); if (e.target.value !== 'custom') set('container_custom_name', '') }}>
                {Object.entries(CONTAINERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label-base">Price (₹) — editable</label>
              <input className="input-base" type="number" step="0.5" value={form.container_price} onChange={e => set('container_price', e.target.value)} />
            </div>
          </div>
          {form.container_type === 'custom' && (
            <div className="mt-2">
              <label className="label-base">Custom Container Name *</label>
              <input className="input-base" placeholder="e.g. 1L Glass Bottle" value={form.container_custom_name} onChange={e => set('container_custom_name', e.target.value)} />
            </div>
          )}
        </div>

        {/* Sticker */}
        <div className="mt-3 rounded-lg p-3 bg-gray-50 border border-gray-100">
          <div className="section-title">Sticker</div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-base">Type</label>
              <select className="input-base" value={form.sticker_type} onChange={e => { set('sticker_type', e.target.value); set('sticker_price', STICKERS[e.target.value]?.price ?? 0); if (e.target.value !== 'custom') set('sticker_custom_name', '') }}>
                {Object.entries(STICKERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label-base">Price (₹) — editable</label>
              <input className="input-base" type="number" step="0.5" value={form.sticker_price} onChange={e => set('sticker_price', e.target.value)} />
            </div>
          </div>
          {form.sticker_type === 'custom' && (
            <div className="mt-2">
              <label className="label-base">Custom Sticker Name *</label>
              <input className="input-base" placeholder="e.g. Premium Gold Label" value={form.sticker_custom_name} onChange={e => set('sticker_custom_name', e.target.value)} />
            </div>
          )}
        </div>

        <div className="mt-3">
          <label className="label-base">Fill Qty per Container (kg/litre/pieces)</label>
          <input className="input-base max-w-[200px]" type="number" step="0.05" placeholder="0.5" value={form.fill_quantity_kg} onChange={e => set('fill_quantity_kg', e.target.value)} />
        </div>

        {/* Toggles */}
        <div className="mt-3 rounded-lg p-3 bg-gray-50 border border-gray-100">
          {[['Container includes 18% GST?', 'container_gst'], ['Apply Hot Seal (₹1/unit)?', 'hot_seal']].map(([l, k]) => (
            <div key={k} className="flex justify-between items-center py-2 first:pt-0 last:pb-0 border-b last:border-0 border-gray-100">
              <span className="text-sm text-gray-600">{l}</span>
              <button onClick={() => set(k, !form[k])} className={`w-9 h-5 rounded-full transition-colors relative ${form[k] ? 'bg-emerald-500' : 'bg-gray-300'}`}>
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${form[k] ? 'left-[18px]' : 'left-0.5'}`} />
              </button>
            </div>
          ))}
        </div>

        {/* Live Cost Preview */}
        {ready && (
          <div className="mt-4 rounded-lg p-4 bg-emerald-50 border border-emerald-100">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 mb-2">Final Product Cost Breakdown</div>
            {[
              ['Raw Material', `₹${cost.raw}`, `${form.purchase_cost_per_kg} × ${form.fill_quantity_kg}`],
              ['Container' + (form.container_gst ? ' (incl. 18% GST)' : ''), `₹${cost.cont}`, ''],
              ['Sticker', `₹${cost.stk}`, ''],
              ['Hot Seal', `₹${cost.seal}`, ''],
            ].map(([k, v, detail]) => (
              <div key={k} className="flex justify-between items-center text-sm py-1 border-b border-emerald-100">
                <div>
                  <span className="text-emerald-800/70">{k}</span>
                  {detail && <span className="text-xs text-emerald-600/50 ml-1.5">({detail})</span>}
                </div>
                <span className="font-medium text-emerald-900">{v}</span>
              </div>
            ))}
            <div className="flex justify-between text-base font-bold mt-2 pt-2 border-t-2 border-emerald-200 text-emerald-900">
              <span>Total Cost / Unit</span><span>₹{cost.total}</span>
            </div>
            {parseFloat(form.sell_price) > 0 && (
              <div className="flex justify-between text-sm mt-1 text-emerald-700">
                <span>Gross Margin</span>
                <span className="font-semibold">₹{cost.gross} ({cost.margin}%)</span>
              </div>
            )}
            {parseFloat(cost.margin) > 0 && parseFloat(cost.margin) < 15 && (
              <div className="mt-2 text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">
                Low margin — consider adjusting sell price or sourcing costs.
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteMut.mutate({ name: deleteTarget.name, id: deleteTarget.id })}
        title={`Delete "${deleteTarget?.label}"?`}
        description="This removes the packaging configuration."
      />
    </PageShell>
  )
}
