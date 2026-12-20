import { useState } from 'react'
import * as api from '../lib/api.js'
import { Empty, Field, Icon, Modal, Pill, Spinner, Switch, useToast } from '../lib/ui.jsx'
import { qty, stockState } from '../lib/util.js'
import { hasErrors, nameError, qtyError } from '../lib/validate.js'
import { useVendorData } from './data.jsx'

function ItemModal({ item, onClose, onDone }) {
  const toast = useToast()
  const [f, setF] = useState(item ? { ...item, unit_cost: item.unit_cost ?? '' } : { name: '', kind: 'ingredient', unit: 'kg', quantity: 10, reorder_level: 3, available: true, unit_cost: '' })
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const ve = { name: nameError(f.name, 'item name'), unit: f.unit.trim() ? '' : 'Enter a unit, for example kg or pcs.', quantity: qtyError(f.quantity, 'current stock'), reorder_level: qtyError(f.reorder_level, 'low-stock level'), unit_cost: f.unit_cost === '' || (Number(f.unit_cost) >= 0 && Number(f.unit_cost) < 100000) ? '' : 'Enter a cost of 0 or more, or leave it empty.' }
  async function save(e) {
    e.preventDefault(); setTried(true)
    if (hasErrors(ve)) return
    setBusy(true)
    try {
      await api.saveInventoryItem({ ...f, quantity: Number(f.quantity), reorder_level: Number(f.reorder_level), unit_cost: f.unit_cost === '' ? null : Number(f.unit_cost) })
      toast(item ? 'Item updated' : `${f.name} added to inventory`); onDone(); onClose()
    } catch (x) { toast(x.message, 'err') } finally { setBusy(false) }
  }
  return (
    <Modal title={item ? 'Edit inventory item' : 'Add food item or ingredient'} onClose={onClose}>
      <form className="form" onSubmit={save} noValidate>
        <Field label="Name" error={tried && ve.name}><input className="input" value={f.name} onChange={set('name')} placeholder="e.g. Rice, Chicken, Teh tarik mix" /></Field>
        <div className="grid2">
          <Field label="Type"><select className="input" value={f.kind} onChange={set('kind')}><option value="ingredient">Ingredient</option><option value="ready">Ready-made food or drink</option></select></Field>
          <Field label="Unit" error={tried && ve.unit}><input className="input" value={f.unit} onChange={set('unit')} list="units" /><datalist id="units"><option>kg</option><option>g</option><option>L</option><option>pcs</option><option>btl</option><option>sachet</option></datalist></Field>
          <Field label="Current stock" error={tried && ve.quantity}><input className="input" type="number" min="0" step="any" value={f.quantity} onChange={set('quantity')} /></Field>
          <Field label="Low-stock alert at" hint="You get a notification when stock drops to this level." error={tried && ve.reorder_level}><input className="input" type="number" min="0" step="any" value={f.reorder_level} onChange={set('reorder_level')} /></Field>
          <Field label="Cost per unit (RM, optional)" hint="Used to work out ingredient cost and profit." error={tried && ve.unit_cost}><input className="input" type="number" min="0" step="any" value={f.unit_cost} onChange={set('unit_cost')} placeholder="e.g. 3.20" /></Field>
        </div>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : item ? 'Save changes' : 'Add to inventory'}</button>
      </form>
    </Modal>
  )
}

export default function VendorInventory() {
  const { inventory, menu, loading, reload } = useVendorData()
  const toast = useToast()
  const [modal, setModal] = useState(null)
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const low = inventory.filter((i) => stockState(i) !== 'ok')
  const byTab = filter === 'all' ? inventory : filter === 'alerts' ? low : inventory.filter((i) => i.kind === filter)
  const needle = q.trim().toLowerCase()
  const shown = needle ? byTab.filter((i) => i.name.toLowerCase().includes(needle)) : byTab

  const run = async (fn, msg) => { try { await fn(); if (msg) toast(msg); reload() } catch (e) { toast(e.message, 'err') } }
  const bump = (i, d) => {
    const step = ['kg', 'L'].includes(i.unit) ? 0.5 : 1
    return run(() => api.setStock(i.id, Math.max(0, +(Number(i.quantity) + d * step).toFixed(3))))
  }
  return (
    <div className="stack">
      <div className="vhead">
        <div><p className="eyebrow">NO. 04 · <b>INVENTORY</b></p><h1>Inventory</h1><p className="sub">Stock is deducted when you confirm an order, and returned if you cancel it.</p></div>
        <button className="btn btn-primary" onClick={() => setModal('new')}><Icon name="plus" size={16} />Add item</button>
      </div>
      {low.length > 0 && <div className="note"><Icon name="alert" /><span><b>{low.length} item{low.length > 1 ? 's' : ''} need restocking:</b> {low.map((i) => i.name).join(', ')}.</span></div>}
      <label className="searchbox"><Icon name="search" size={16} /><input className="input" type="search" placeholder="Search inventory" aria-label="Search inventory" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="tabs" role="group" aria-label="Filter">
        {[['all', 'All'], ['alerts', 'Alerts'], ['ingredient', 'Ingredients'], ['ready', 'Ready-made']].map(([k, l]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      <div className="card card-flush table-wrap">
        {loading ? <Spinner /> : shown.length === 0 ? <Empty title="Nothing here">{inventory.length ? 'No items match your search or filter.' : 'Add your first ingredient to start tracking stock.'}</Empty> : (
          <table><thead><tr><th>Item</th><th>Stock</th><th>Update</th><th>Status</th><th>Available</th><th /></tr></thead><tbody>
            {shown.map((i) => {
              const s = stockState(i)
              const used = menu.filter((m) => m.recipe.some((r) => r.inventory_item_id === i.id)).map((m) => m.name)
              return (
                <tr key={i.id}>
                  <td><b>{i.name}</b><div className="muted small">{used.length ? 'Used in ' + used.slice(0, 2).join(', ') + (used.length > 2 ? ` +${used.length - 2}` : '') : 'Not linked to a menu item'}</div></td>
                  <td className="num"><b>{qty(i.quantity)} {i.unit}</b><div className="muted small">Alert at {qty(i.reorder_level)}{i.unit_cost != null ? ` · RM ${Number(i.unit_cost).toFixed(2)}/${i.unit}` : ''}</div></td>
                  <td><div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    <button className="btn btn-icon btn-sm" aria-label={'Reduce ' + i.name} onClick={() => bump(i, -1)}><Icon name="minus" size={14} /></button>
                    <input className="input num" style={{ width: 80 }} type="number" min="0" step="any" aria-label={'Quantity of ' + i.name} defaultValue={qty(i.quantity)} key={i.id + i.quantity}
                      onBlur={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v) && v >= 0 && v !== Number(i.quantity)) run(() => api.setStock(i.id, v), 'Stock updated') }} />
                    <button className="btn btn-icon btn-sm" aria-label={'Add ' + i.name} onClick={() => bump(i, 1)}><Icon name="plus" size={14} /></button>
                  </div></td>
                  <td>{!i.available ? <Pill>Unavailable</Pill> : s === 'out' ? <Pill tone="red">Sold out</Pill> : s === 'low' ? <Pill tone="amber">Low stock</Pill> : <Pill tone="green">In stock</Pill>}</td>
                  <td><Switch checked={i.available} label={i.name + ' available'} onChange={(v) => run(() => api.setInventoryAvailable(i.id, v), i.name + (v ? ' marked available' : ' marked unavailable'))} /></td>
                  <td className="r"><button className="btn btn-icon btn-sm" aria-label={'Edit ' + i.name} onClick={() => setModal(i)}><Icon name="edit" size={15} /></button></td>
                </tr>
              )
            })}
          </tbody></table>)}
      </div>
      {modal && <ItemModal item={modal === 'new' ? null : modal} onClose={() => setModal(null)} onDone={reload} />}
    </div>
  )
}
