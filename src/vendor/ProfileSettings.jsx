import { useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Link, useRouter } from '../lib/router.jsx'
import { ErrorNote, Field, ImagePicker, Switch, useToast } from '../lib/ui.jsx'
import { UTM_LOCATIONS } from '../lib/util.js'

export function VendorProfile() {
  const { vendor, refresh } = useAuth()
  const toast = useToast()
  const [f, setF] = useState({ name: vendor.name, description: vendor.description, location: vendor.location, phone: vendor.phone, whatsapp: vendor.whatsapp, offers_delivery: Boolean(vendor.offers_delivery), delivery_fee: String(vendor.delivery_fee ?? 0) })
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function save(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      const patch = { ...f, delivery_fee: Math.max(0, Number(f.delivery_fee) || 0) }
      if (file) patch.logo_url = await api.uploadImage(file, 'logo')
      await api.updateVendor(patch); await refresh(); toast('Business profile saved')
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <div className="vhead"><div><p className="eyebrow">NO. 07 · <b>BUSINESS PROFILE</b></p><h1>Business profile</h1><p className="sub">This is what students see on your shop page.</p></div><Link to={'/shop/' + vendor.id} className="btn">Preview shop</Link></div>
      <form className="card form" onSubmit={save}>
        <ImagePicker round name={f.name} preview={vendor.logo_url} label="Change logo" onPick={setFile} />
        <Field label="Business name"><input className="input" required value={f.name} onChange={set('name')} /></Field>
        <Field label="Location in UTM"><select className="input" value={f.location} onChange={set('location')}>{[...new Set([f.location, ...UTM_LOCATIONS].filter(Boolean))].map((l) => <option key={l}>{l}</option>)}</select></Field>
        <div className="grid2">
          <Field label="Phone number"><input className="input" type="tel" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="WhatsApp number"><input className="input" type="tel" value={f.whatsapp} onChange={set('whatsapp')} /></Field>
        </div>
        <Field label="Description"><textarea className="input" value={f.description} onChange={set('description')} /></Field>
        <div className="row between" style={{ flexWrap: 'nowrap' }}><div><b>Offer delivery</b><p className="muted small">Students can choose delivery to their kolej at checkout.</p></div><Switch checked={f.offers_delivery} onChange={(v) => setF({ ...f, offers_delivery: v })} label="Offer delivery" /></div>
        {f.offers_delivery && <Field label="Delivery fee (RM)" hint="Use 0 for free delivery"><input className="input" type="number" min="0" step="0.10" value={f.delivery_fee} onChange={set('delivery_fee')} /></Field>}
        {err && <ErrorNote>{err}</ErrorNote>}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
    </div>
  )
}

export function VendorSettings() {
  const { vendor, user, refresh, logout } = useAuth()
  const { navigate } = useRouter()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  async function toggle(v) {
    try { await api.updateVendor({ is_open: v }); await refresh(); toast(v ? 'You are now accepting orders' : 'You have stopped taking orders') } catch (e) { toast(e.message, 'err') }
  }
  async function changePw(e) {
    e.preventDefault(); setErr('')
    if (pw.length < 6) return setErr('Use at least 6 characters.')
    try { await api.updatePassword(pw); setPw(''); toast('Password changed') } catch (x) { setErr(x.message) }
  }
  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <div className="vhead"><div><p className="eyebrow">NO. 07 · <b>SETTINGS</b></p><h1>Settings</h1><p className="sub">Account and ordering preferences.</p></div></div>
      <div className="card stack" style={{ gap: 12 }}>
        <div className="row between"><div><b>Accept new orders</b><p className="muted small">Turn off when you are closed or sold out. Students can still view your menu.</p></div><Switch checked={vendor.is_open} onChange={toggle} label="Accept new orders" /></div>
      </div>
      <form className="card form" onSubmit={changePw}>
        <h3>Account</h3>
        <Field label="Login email"><input className="input" value={user.email} disabled /></Field>
        <Field label="New password" hint="At least 6 characters"><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        {err && <ErrorNote>{err}</ErrorNote>}
        <button className="btn" disabled={!pw}>Change password</button>
      </form>
      <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={async () => { await logout(); navigate('/business/login') }}>Log out</button>
    </div>
  )
}
