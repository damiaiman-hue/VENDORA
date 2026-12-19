import { useState } from 'react'
import * as api from '../lib/api.js'
import { Empty, Field, Icon, ImagePicker, Modal, Pill, Spinner, Switch, useToast } from '../lib/ui.jsx'
import { menuStatus, money, qty } from '../lib/util.js'
import { hasErrors, nameError, priceError } from '../lib/validate.js'
import { useVendorData } from './data.jsx'

function MenuModal({ item, inventory, onClose, onDone }) {
  const toast = useToast()
  const [f, setF] = useState(item ? { ...item, price: String(item.price) } : { name: '', description: '', category: 'Mains', price: '', available: true, image_url: null, recipe: [] })
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const ve = { name: nameError(f.name, 'item name'), price: priceError(f.price), category: f.category.trim() ? '' : 'Enter a category, for example Rice or Drinks.', recipe: f.recipe.some((r) => !(Number(r.quantity) > 0)) ? 'Each ingredient needs a quantity above 0, or remove it.' : '' }
  const setRecipe = (recipe) => setF({ ...f, recipe })

  async function save(e) {
    e.preventDefault(); setTried(true)
    if (hasErrors(ve)) return
    setBusy(true)
    try {
      let image_url = f.image_url
      if (file) image_url = await api.uploadImage(file, 'menu')
      const recipe = f.recipe.filter((r) => r.inventory_item_id && Number(r.quantity) > 0).map((r) => ({ inventory_item_id: r.inventory_item_id, quantity: Number(r.quantity) }))
      await api.saveMenuItem({ ...f, price: Number(f.price), image_url, recipe })
      toast(item ? `${f.name} updated` : `${f.name} added to your menu`); onDone(); onClose()
    } catch (x) { toast(x.message, 'err') } finally { setBusy(false) }
  }
  return (
    <Modal wide title={item ? 'Edit menu item' : 'Add menu item'} onClose={onClose}>
      <form className="form" onSubmit={save} noValidate>
        <ImagePicker name={f.name} preview={f.image_url} onPick={setFile} />
        <div className="grid2">
          <Field label="Item name" error={tried && ve.name}><input className="input" value={f.name} onChange={set('name')} /></Field>
          <Field label="Price (RM)" error={tried && ve.price}><input className="input" type="number" min="0" step="0.10" value={f.price} onChange={set('price')} /></Field>
          <Field label="Category" error={tried && ve.category}><input className="input" value={f.category} onChange={set('category')} placeholder="Rice, Drinks, Snacks…" /></Field>
          <Field label="Availability"><select className="input" value={f.available ? '1' : '0'} onChange={(e) => setF({ ...f, available: e.target.value === '1' })}><option value="1">Available</option><option value="0">Unavailable</option></select></Field>
        </div>
        <Field label="Description"><textarea className="input" value={f.description} onChange={set('description')} /></Field>
        <div>
          <span className="field-l">Ingredients per serving</span>
          <p className="field-h" style={{ margin: '2px 0 10px' }}>Link stock so this item shows as sold out when an ingredient runs out.</p>
          {f.recipe.map((r, idx) => (
            <div className="rrow" key={idx}>
              <select className="input" aria-label="Ingredient" value={r.inventory_item_id} onChange={(e) => setRecipe(f.recipe.map((x, i) => (i === idx ? { ...x, inventory_item_id: e.target.value } : x)))}>
                {inventory.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
              </select>
              <input className="input" type="number" min="0" step="any" aria-label="Quantity per serving" value={r.quantity} onChange={(e) => setRecipe(f.recipe.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))} />
              <button type="button" className="btn btn-icon" aria-label="Remove ingredient" onClick={() => setRecipe(f.recipe.filter((_, i) => i !== idx))}><Icon name="x" size={16} /></button>
            </div>
          ))}
          <button type="button" className="btn btn-sm" disabled={!inventory.length} onClick={() => setRecipe([...f.recipe, { inventory_item_id: inventory[0].id, quantity: 1 }])}><Icon name="plus" size={14} />Add ingredient</button>
          {tried && ve.recipe && <span className="field-e" role="alert"><Icon name="alert" size={14} />{ve.recipe}</span>}
          {!inventory.length && <p className="field-h" style={{ marginTop: 8 }}>Add ingredients in Inventory first to link them here.</p>}
        </div>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : item ? 'Save changes' : 'Add to menu'}</button>
      </form>
    </Modal>
  )
}

export default function VendorMenu() {
  const { menu, inventory, loading, reload } = useVendorData()
  const toast = useToast()
  const [modal, setModal] = useState(null)
  const [del, setDel] = useState(null)
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const shown = needle ? menu.filter((m) => `${m.name} ${m.category}`.toLowerCase().includes(needle)) : menu
  const run = async (fn, msg) => { try { await fn(); if (msg) toast(msg); reload() } catch (e) { toast(e.message, 'err') } }
  return (
    <div className="stack">
      <div className="vhead">
        <div><p className="eyebrow">NO. 05 · <b>MENU MANAGEMENT</b></p><h1>Menu management</h1><p className="sub">What students see when they open your shop. Items sell out automatically when linked stock runs out.</p></div>
        <button className="btn btn-primary" onClick={() => setModal('new')}><Icon name="plus" size={16} />Add menu item</button>
      </div>
      {menu.length > 0 && <label className="searchbox"><Icon name="search" size={16} /><input className="input" type="search" placeholder="Search menu by name or category" aria-label="Search menu" value={q} onChange={(e) => setQ(e.target.value)} /></label>}
      {loading ? <Spinner /> : menu.length === 0 ? <div className="card"><Empty title="Your menu is empty">Add your first dish so students can order it.</Empty></div> : shown.length === 0 ? <div className="card"><Empty title="No matches">Nothing on your menu matches "{q}".</Empty></div> : (
        <div className="mgrid">
          {shown.map((m) => {
            const s = menuStatus(m, inventory)
            return (
              <article className="mcard" key={m.id}>
                <div className="mp">{m.image_url ? <img src={m.image_url} alt="" /> : <Icon name="menu" size={36} />}</div>
                <div className="mb">
                  <div className="row between" style={{ flexWrap: 'nowrap', alignItems: 'baseline' }}><b>{m.name}</b><span className="price">{money(m.price)}</span></div>
                  <p className="muted small">{m.description || m.category}</p>
                  <div>{s.ok ? <Pill tone="green">Available{s.left != null ? ` · about ${s.left} left` : ''}</Pill> : <Pill tone={m.available ? 'red' : 'neutral'}>{m.available ? 'Sold out' : 'Hidden'}</Pill>}{!s.ok && m.available && <span className="muted small"> {s.why}</span>}</div>
                  <div className="row between" style={{ marginTop: 'auto', paddingTop: 8 }}>
                    <div className="row" style={{ gap: 8 }}><Switch checked={m.available} label={m.name + ' available'} onChange={(v) => run(() => api.setMenuAvailable(m.id, v), m.name + (v ? ' is now visible' : ' hidden from students'))} /><span className="small muted">Visible</span></div>
                    <div className="row" style={{ gap: 6 }}>
                      <button className="btn btn-icon btn-sm" aria-label={'Edit ' + m.name} onClick={() => setModal(m)}><Icon name="edit" size={15} /></button>
                      <button className="btn btn-icon btn-sm btn-danger" aria-label={'Delete ' + m.name} onClick={() => setDel(m)}><Icon name="trash" size={15} /></button>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
      {modal && <MenuModal item={modal === 'new' ? null : modal} inventory={inventory} onClose={() => setModal(null)} onDone={reload} />}
      {del && (
        <Modal title="Delete menu item" onClose={() => setDel(null)} footer={<><button className="btn" onClick={() => setDel(null)}>Keep it</button><button className="btn btn-dark" onClick={() => run(() => api.deleteMenuItem(del.id), 'Menu item deleted').then(() => setDel(null))}>Delete item</button></>}>
          <p>Delete <b>{del.name}</b>? Past orders keep their record. This cannot be undone.</p>
        </Modal>
      )}
    </div>
  )
}
