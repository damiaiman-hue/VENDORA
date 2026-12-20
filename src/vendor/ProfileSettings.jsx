import { useEffect, useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Link, useRouter } from '../lib/router.jsx'
import { ErrorNote, Field, Icon, ImagePicker, PasswordInput, Switch, useToast } from '../lib/ui.jsx'
import { KOLEJ, UTM_LOCATIONS } from '../lib/util.js'
import StorageNote from '../lib/StorageNote.jsx'
import { hasErrors, minutesError, nameError, passwordError, phoneError } from '../lib/validate.js'

export function VendorProfile() {
  const { vendor, refresh } = useAuth()
  const { query } = useRouter()
  const focus = query.get('focus')
  useEffect(() => {
    const el = focus && document.getElementById(focus + '-settings')
    if (el) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150)
  }, [focus])
  const toast = useToast()
  const [f, setF] = useState({ name: vendor.name, description: vendor.description, location: vendor.location, phone: vendor.phone, whatsapp: vendor.whatsapp, offers_delivery: Boolean(vendor.offers_delivery), prep_minutes: String(vendor.prep_minutes ?? 20) })
  const [zones, setZones] = useState(() => Object.fromEntries((vendor.delivery_zones || []).map((z) => [z.name, { fee: String(z.fee), minutes: String(z.minutes) }])))
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tried, setTried] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const zoneErr = Object.entries(zones).map(([k, z]) => (Number(z.fee) >= 0 && z.fee !== '' ? minutesError(z.minutes, 1, 60) && `${k}: ${minutesError(z.minutes, 1, 60)}` : `${k}: enter a fee (use 0 for free).`)).find(Boolean) || ''
  const ve = { name: nameError(f.name, 'business name'), phone: phoneError(f.phone), whatsapp: phoneError(f.whatsapp, 'WhatsApp number'), prep: minutesError(f.prep_minutes, 5, 180), zones: f.offers_delivery ? (Object.keys(zones).length === 0 ? 'Pick at least one kolej you deliver to, or switch delivery off.' : zoneErr) : '' }
  async function save(e) {
    e.preventDefault(); setErr(''); setTried(true)
    if (hasErrors(ve)) return setErr('Please fix the highlighted fields.')
    setBusy(true)
    try {
      const patch = {
        ...f,
        prep_minutes: Math.min(180, Math.max(5, Math.round(Number(f.prep_minutes) || 20))),
        delivery_zones: KOLEJ.filter((k) => zones[k]).map((k) => ({ name: k, fee: Math.max(0, Number(zones[k].fee) || 0), minutes: Math.min(60, Math.max(1, Math.round(Number(zones[k].minutes) || 10))) })),
      }
      if (file) patch.logo_url = await api.uploadImage(file, 'logo')
      await api.updateVendor(patch); await refresh(); toast('Business profile saved')
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <div className="vhead"><div><p className="eyebrow">NO. 07 · <b>BUSINESS PROFILE</b></p><h1>Business profile</h1><p className="sub">This is what students see on your shop page.</p></div><Link to={'/shop/' + vendor.id} className="btn">Preview shop</Link></div>
      <form className="card form" onSubmit={save} noValidate>
        <ImagePicker round name={f.name} preview={vendor.logo_url} label="Change logo" onPick={setFile} />
        <Field label="Business name" error={tried && ve.name}><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Location in UTM"><select className="input" value={f.location} onChange={set('location')}>{[...new Set([f.location, ...UTM_LOCATIONS].filter(Boolean))].map((l) => <option key={l}>{l}</option>)}</select></Field>
        <div className="grid2">
          <Field label="Phone number" error={tried && ve.phone}><input className="input" type="tel" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="WhatsApp number" error={tried && ve.whatsapp}><input className="input" type="tel" value={f.whatsapp} onChange={set('whatsapp')} /></Field>
        </div>
        <Field label="Description"><textarea className="input" value={f.description} onChange={set('description')} /></Field>
        <div id="delivery-settings" className="row between" style={{ flexWrap: 'nowrap' }}><div><b>Offer delivery</b><p className="muted small">Students can choose delivery to their kolej at checkout.</p></div><Switch checked={f.offers_delivery} onChange={(v) => setF({ ...f, offers_delivery: v })} label="Offer delivery" /></div>
        <Field id="eta-settings" label="Usual preparing time (minutes)" hint="Students see an estimate based on this, like on a delivery app." error={tried && ve.prep}><input className="input" type="number" min="5" max="180" value={f.prep_minutes} onChange={set('prep_minutes')} /></Field>
        {f.offers_delivery && (
          <div className="zones">
            <p className="eyebrow">Delivery fee and travel time by kolej</p>
            {tried && ve.zones && <span className="field-e" role="alert" style={{ marginBottom: 8 }}><Icon name="alert" size={14} />{ve.zones}</span>}
            <p className="field-h" style={{ margin: '0 0 10px' }}>Tick the kolej you deliver to. For each one set the fee, and the time it takes to get to that college (in minutes). Customers see this as their delivery estimate. Closer kolej can cost less.</p>
            {KOLEJ.map((k) => {
              const z = zones[k]
              return (
                <div className={'zrow' + (z ? ' on' : '')} key={k}>
                  <label className="zname"><input type="checkbox" checked={Boolean(z)} onChange={(e) => { const n = { ...zones }; if (e.target.checked) n[k] = { fee: '1', minutes: '10' }; else delete n[k]; setZones(n) }} />{k}</label>
                  {z && <><label className="zin"><span>RM</span><input className="input" type="number" min="0" step="0.5" aria-label={'Delivery fee for ' + k} value={z.fee} onChange={(e) => setZones({ ...zones, [k]: { ...z, fee: e.target.value } })} /></label>
                  <label className="zin"><input className="input" type="number" min="1" max="60" aria-label={'Minutes to get to ' + k} value={z.minutes} onChange={(e) => setZones({ ...zones, [k]: { ...z, minutes: e.target.value } })} /><span>min to get there</span></label></>}
                </div>
              )
            })}
          </div>
        )}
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
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState('')
  async function toggle(v) {
    try { await api.updateVendor({ is_open: v }); await refresh(); toast(v ? 'You are now accepting orders' : 'You have stopped taking orders') } catch (e) { toast(e.message, 'err') }
  }
  async function changePw(e) {
    e.preventDefault(); setErr('')
    if (passwordError(pw)) return setErr(passwordError(pw))
    if (pw !== pw2) return setErr('Passwords do not match.')
    try { await api.updatePassword(pw); setPw(''); setPw2(''); toast('Password changed') } catch (x) { setErr(x.message) }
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
        <Field label="New password" hint="At least 8 characters, with a letter and a number"><PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Field label="Confirm new password"><PasswordInput value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
        {err && <ErrorNote>{err}</ErrorNote>}
        <button className="btn" disabled={!pw}>Change password</button>
      </form>
      <StorageNote />
      <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={async () => { await logout(); navigate('/business/login') }}>Log out</button>
    </div>
  )
}
