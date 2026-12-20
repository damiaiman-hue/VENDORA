import { useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Link } from '../lib/router.jsx'
import { Icon, useToast } from '../lib/ui.jsx'
import { menuStatus } from '../lib/util.js'
import { useVendorData } from './data.jsx'

const key = (id) => 'vendora.guide.hidden.' + id
const read = (id) => { try { return localStorage.getItem(key(id)) === '1' } catch { return false } }
const write = (id, v) => { try { v ? localStorage.setItem(key(id), '1') : localStorage.removeItem(key(id)) } catch { /* remembered only for this visit */ } }

// Every tick is worked out from the business's real profile, stock and menu, never stored separately.
export function useSetupSteps() {
  const { vendor } = useAuth()
  const { inventory, menu } = useVendorData()
  const profileOk = ['description', 'location', 'phone'].every((k) => String(vendor[k] || '').trim())
  const orderable = menu.filter((m) => menuStatus(m, inventory).ok)
  const steps = [
    { id: 'profile', done: profileOk, title: 'Complete your business profile', text: 'Add a short description, where you are in UTM and a phone number so students can find and contact you. You can also add your QR or bank details under Payments.', to: '/business/profile', cta: 'Open profile' },
    { id: 'stock', done: inventory.length > 0, title: 'Add your ingredients to inventory', text: 'Add what you cook with, how much you have and when to warn you. Add a cost per unit if you want profit figures.', to: '/business/inventory', cta: 'Open inventory' },
    { id: 'menu', done: menu.length > 0, title: 'Create menu items and set prices', text: 'Add each dish with its price. Link its ingredients so stock goes down automatically when you confirm an order.', to: '/business/menu', cta: 'Open menu' },
    { id: 'avail', done: orderable.length > 0, title: 'Check item availability', text: 'Switch items on or off here. An item shows as sold out by itself when an ingredient runs out.', to: '/business/menu', cta: 'Manage availability' },
    { id: 'open', done: !!vendor.is_open && profileOk && orderable.length > 0, title: 'Start accepting orders', text: 'Turn on "Accept new orders". Students will see your stall and can order straight away.', to: '/business/profile', cta: 'Open shop', action: true },
  ]
  return { steps, vendor }
}

export default function SetupGuide() {
  const { steps, vendor } = useSetupSteps()
  const { refresh } = useAuth()
  const toast = useToast()
  const [hidden, setHidden] = useState(() => read(vendor.id))
  const done = steps.filter((s) => s.done).length
  const all = done === steps.length
  const next = steps.find((s) => !s.done)
  const hide = (v) => { write(vendor.id, v); setHidden(v) }
  async function openShop() { try { await api.updateVendor({ is_open: true }); await refresh(); toast('You are now accepting orders') } catch (e) { toast(e.message, 'err') } }

  if (hidden) return <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => hide(false)}>Show setup guide{all ? '' : ` (${done}/${steps.length})`}</button>
  return (
    <section className="card guide" aria-label="Setup guide">
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div><h3>{all ? 'You are ready to take orders' : 'Get your stall ready'}</h3><p className="muted small">{all ? 'Everything is set up. Orders from students will appear in Orders.' : `${done} of ${steps.length} steps done. Follow them in order, it takes about ten minutes.`}</p></div>
        <button className="btn btn-sm" onClick={() => hide(true)}>{all ? 'Done' : 'Hide'}</button>
      </div>
      <div className="gbar" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done} aria-label="Setup progress"><i style={{ width: (done / steps.length) * 100 + '%' }} /></div>
      <ol className="gsteps">
        {steps.map((s, i) => (
          <li key={s.id} className={(s.done ? 'done ' : '') + (next && next.id === s.id ? 'next' : '')}>
            <span className="gmark" aria-hidden="true">{s.done ? <Icon name="check" size={14} /> : i + 1}</span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <b>{s.title}</b><span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span>
              {(!s.done || all === false) && next && next.id === s.id && <p className="muted small">{s.text}</p>}
            </div>
            {!s.done && next && next.id === s.id && (s.action && steps.slice(0, 4).every((x) => x.done)
              ? <button className="btn btn-sm btn-primary" onClick={openShop}>{s.cta}</button>
              : <Link to={s.to} className="btn btn-sm btn-primary">{s.cta}</Link>)}
          </li>
        ))}
      </ol>
    </section>
  )
}
