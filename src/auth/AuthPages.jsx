import { useState } from 'react'
import { emailError, hasErrors, nameError, passwordError, phoneError } from '../lib/validate.js'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Link, useRouter } from '../lib/router.jsx'
import { Field, Icon, ImagePicker, Spinner } from '../lib/ui.jsx'
import { UTM_LOCATIONS } from '../lib/util.js'

export function Brand({ to = '/' }) {
  return <Link to={to} className="brand"><span className="brand-mark"><Icon name="store" /></span>Vendora</Link>
}

function AuthFrame({ heading, blurb, brandTo, children }) {
  return (
    <div className="auth">
      <aside className="auth-art">
        <Brand to={brandTo} />
        <div><p className="eyebrow" style={{ marginBottom: 14 }}>Vendora / <b>UTM food, ordered ahead</b></p><h1>{heading}</h1><p>{blurb}</p></div>
        <p className="eyebrow" style={{ margin: 0 }}>Made for the food stalls and students of UTM</p>
      </aside>
      <main className="auth-main"><div className="auth-card">{children}</div></main>
    </div>
  )
}

function DemoHint({ role, fill }) {
  const list = api.demoAccounts?.[role]
  if (!list) return null
  return (
    <div className="demo-box">
      <b>Preview mode.</b> Accounts here are saved in this browser only. Try a demo account:
      {list.map((a) => <div key={a.email}><button type="button" onClick={() => fill(a)}>{a.label}</button> <span className="muted">({a.email} / {a.password})</span></div>)}
    </div>
  )
}

// Shared by the student login page and the business login page.
export function LoginPage({ role }) {
  const { refresh } = useAuth()
  const { navigate, query } = useRouter()
  const vendor = role === 'vendor'
  const [f, setF] = useState({ email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tried, setTried] = useState(false)
  const [offer, setOffer] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const ve = tried ? { email: emailError(f.email), password: f.password ? '' : 'Enter your password.' } : {}
  async function becomeCustomer() {
    setBusy(true); setErr('')
    try { await api.enableCustomerAccess(); await refresh(); navigate(query.get('next') || '/explore') }
    catch (x) { setErr(x.message || 'Could not switch this on') } finally { setBusy(false) }
  }
  async function declineOffer() { await api.signOut(); await refresh(); setOffer(false); setF({ email: '', password: '' }) }

  async function submit(e) {
    e.preventDefault()
    setErr(''); setTried(true)
    if (emailError(f.email) || !f.password) return
    setBusy(true)
    try {
      await api.signIn(f.email.trim(), f.password)
      const s = await api.getSession()
      if (!vendor && s.profile?.role === 'vendor' && !s.profile.is_customer) {
        setOffer(true); return   // a business owner: ask before letting this login order food too
      }
      if (vendor && s.profile?.role !== 'vendor') {
        await api.signOut(); await refresh()
        throw new Error('This is a customer account. Use the customer login instead.')
      }
      await refresh()
      navigate(query.get('next') || (vendor ? '/business' : '/explore'))
    } catch (x) {
      setErr(x.message || 'Could not log in')
    } finally { setBusy(false) }
  }

  return (
    <AuthFrame brandTo={vendor ? '/business/login' : '/'}
      heading={vendor ? 'Run your stall from one calm place.' : 'Hungry? Order ahead and skip the queue.'}
      blurb={vendor ? 'Manage orders, payments, stock and your menu in one dashboard.' : 'Pick a UTM stall, choose a pickup time and track your order.'}>
      <div><h2>{vendor ? 'Business login' : 'Customer login'}</h2><p className="muted" style={{ marginTop: 6 }}>Welcome back. Enter your email and password.</p></div>
      {offer ? (
        <div className="stack">
          <div className="note"><Icon name="alert" /><span>This login belongs to a <b>business account</b>. Do you also want to use it to order food as a customer? Your business stays as it is, and you can open either side with the same email and password.</span></div>
          {err && <div className="note note-err" role="alert"><Icon name="alert" />{err}</div>}
          <button className="btn btn-primary btn-block" disabled={busy} onClick={becomeCustomer}>{busy ? 'Setting up…' : 'Yes, let me order as a customer'}</button>
          <button className="btn btn-block" disabled={busy} onClick={declineOffer}>No, log out</button>
          <p className="muted small">Just want your business dashboard? <Link to="/business">Open it</Link>.</p>
        </div>
      ) : (<>
      <DemoHint role={role} fill={(a) => setF({ email: a.email, password: a.password })} />
      <form className="form" onSubmit={submit} noValidate>
        <Field label="Email" error={ve.email}><input className="input" type="email" autoComplete="username" value={f.email} onChange={set('email')} /></Field>
        <Field label="Password" error={ve.password}><input className="input" type="password" autoComplete="current-password" value={f.password} onChange={set('password')} /></Field>
        {err && <div className="note note-err" role="alert"><Icon name="alert" />{err}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="muted">
        {vendor ? <>New here? <Link to="/business/register">Register your business</Link></> : <>No account yet? <Link to="/signup">Sign up</Link></>}
      </p>
      {!vendor && <p className="muted small">Run a stall? Log in here with your business email to order food too.</p>}
      <p className="muted small">{vendor ? 'Not a business owner? ' : 'Not a customer? '}<Link to="/start">Switch role</Link></p>
      </>)}
    </AuthFrame>
  )
}

export function CustomerSignup() {
  const { refresh } = useAuth()
  const { navigate } = useRouter()
  const [f, setF] = useState({ fullName: '', email: '', password: '', phone: '', whatsapp: '' })
  const [same, setSame] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [tried, setTried] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const ve = { fullName: nameError(f.fullName, 'full name'), email: emailError(f.email), password: passwordError(f.password), phone: phoneError(f.phone), whatsapp: same ? '' : phoneError(f.whatsapp, 'WhatsApp number') }

  async function submit(e) {
    e.preventDefault()
    setErr(''); setTried(true)
    if (hasErrors(ve)) return setErr('Please fix the highlighted fields.')
    setBusy(true)
    try {
      const r = await api.signUpCustomer({ ...f, email: f.email.trim(), whatsapp: same ? f.phone : f.whatsapp })
      if (r.needsConfirmation) setDone(true)
      else { await refresh(); navigate('/explore') }
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }

  return (
    <AuthFrame heading="Order from UTM stalls in a few taps." blurb="Create a customer account to place orders and track them.">
      {done ? (
        <div className="stack">
          <h2>Check your email</h2>
          <div className="note note-ok"><Icon name="check" />Your account was created. Open the confirmation link we emailed to {f.email}, then log in.</div>
          <Link to="/login" className="btn btn-primary">Go to login</Link>
        </div>
      ) : (
        <>
          <div><h2>Create a customer account</h2><p className="muted" style={{ marginTop: 6 }}>Vendors use your WhatsApp number to message you about your order.</p></div>
          <DemoHint role="customer" fill={() => navigate('/login')} />
          <form className="form" onSubmit={submit} noValidate>
            <Field label="Full name" error={tried && ve.fullName}><input className="input" value={f.fullName} onChange={set('fullName')} /></Field>
            <Field label="Email" error={tried && ve.email}><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
            <Field label="Password" hint="At least 8 characters, with a letter and a number" error={tried && ve.password}><input className="input" type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
            <Field label="Phone number" error={tried && ve.phone}><input className="input" type="tel" placeholder="012-345 6789" value={f.phone} onChange={set('phone')} /></Field>
            <label className="check"><input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} />My WhatsApp number is the same</label>
            {!same && <Field label="WhatsApp number" error={tried && ve.whatsapp}><input className="input" type="tel" value={f.whatsapp} onChange={set('whatsapp')} /></Field>}
            {err && <div className="note note-err" role="alert"><Icon name="alert" />{err}</div>}
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
          </form>
          <p className="muted">Already registered? <Link to="/login">Log in</Link></p>
          <p className="muted small">Already run a business here? Log in with that email on the customer login to order food with it. <Link to="/login">Customer login</Link></p>
          <p className="muted small">Not a customer? <Link to="/start">Switch role</Link></p>
        </>
      )}
    </AuthFrame>
  )
}

export function VendorRegister() {
  const { refresh } = useAuth()
  const { navigate } = useRouter()
  const [f, setF] = useState({ businessName: '', ownerName: '', email: '', password: '', phone: '', whatsapp: '', description: '', location: UTM_LOCATIONS[0] })
  const [logo, setLogo] = useState(null)
  const [same, setSame] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null)
  const [tried, setTried] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const ve = { businessName: nameError(f.businessName, 'business name'), ownerName: nameError(f.ownerName, "owner's name"), email: emailError(f.email), password: passwordError(f.password), phone: phoneError(f.phone), whatsapp: same ? '' : phoneError(f.whatsapp, 'WhatsApp number'), description: f.description.trim().length < 10 ? 'Tell students a little about your food (at least 10 characters).' : '' }

  async function submit(e) {
    e.preventDefault()
    setErr(''); setTried(true)
    if (hasErrors(ve)) return setErr('Please fix the highlighted fields.')
    setBusy(true)
    try {
      const r = await api.signUpVendor({ ...f, email: f.email.trim(), whatsapp: same ? f.phone : f.whatsapp, logoFile: logo })
      if (r.needsConfirmation) setDone(r)
      else { await refresh(); navigate('/business') }
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }

  return (
    <AuthFrame brandTo="/business/login" heading="Put your stall in front of every UTM student." blurb="Register your business, add your menu and start receiving orders. Your shop appears on the student site automatically.">
      {done ? (
        <div className="stack">
          <h2>Check your email</h2>
          <div className="note note-ok"><Icon name="check" />Your business was registered. Open the confirmation link we emailed to {f.email}, then log in.{done.logoSkipped && ' You can upload your logo in Business Profile after logging in.'}</div>
          <Link to="/business/login" className="btn btn-primary">Go to login</Link>
        </div>
      ) : (
        <>
          <div><h2>Register your business</h2><p className="muted" style={{ marginTop: 6 }}>Takes about two minutes. You can change everything later.</p></div>
          <DemoHint role="vendor" fill={() => navigate('/business/login')} />
          <form className="form" onSubmit={submit} noValidate>
            <ImagePicker round name={f.businessName} label="Upload logo" onPick={setLogo} />
            <Field label="Business or warung name" error={tried && ve.businessName}><input className="input" value={f.businessName} onChange={set('businessName')} /></Field>
            <Field label="Owner's name" error={tried && ve.ownerName}><input className="input" value={f.ownerName} onChange={set('ownerName')} /></Field>
            <div className="grid2">
              <Field label="Email" error={tried && ve.email}><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
              <Field label="Password" hint="At least 8 characters, with a letter and a number" error={tried && ve.password}><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
            </div>
            <Field label="Phone number" error={tried && ve.phone}><input className="input" type="tel" placeholder="012-345 6789" value={f.phone} onChange={set('phone')} /></Field>
            <label className="check"><input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} />WhatsApp number is the same as my phone</label>
            {!same && <Field label="WhatsApp number" error={tried && ve.whatsapp}><input className="input" type="tel" value={f.whatsapp} onChange={set('whatsapp')} /></Field>}
            <Field label="Location in UTM"><select className="input" value={f.location} onChange={set('location')}>{UTM_LOCATIONS.map((l) => <option key={l}>{l}</option>)}</select></Field>
            <Field label="Business description" error={tried && ve.description}><textarea className="input" placeholder="What do you sell? What are you known for?" value={f.description} onChange={set('description')} /></Field>
            {err && <div className="note note-err" role="alert"><Icon name="alert" />{err}</div>}
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating your business…' : 'Register your business'}</button>
          </form>
          <p className="muted">Already registered? <Link to="/business/login">Log in</Link></p>
          <p className="muted small">Not a business owner? <Link to="/start">Switch role</Link></p>
        </>
      )}
    </AuthFrame>
  )
}

// First screen for anyone who is not logged in: pick a role, then log in or sign up for that role.
export function RoleChooser() {
  return (
    <div className="choose">
      <Brand to="/" />
      <div className="awning" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} />)}</div>
      <div className="choose-in">
        <div>
          <p className="eyebrow">Welcome - <b>who is logging in?</b></p>
          <h1>Welcome to <em>Vendora</em>.<br />Who are you today?</h1>
        </div>
        <div className="choose-cards">
          <Link to="/login" className="rcard">
            <span className="big">01</span>
            <h2>I'm a customer</h2>
            <p>Browse UTM stalls, order for pickup or delivery, and track your food.</p>
            <span className="go">Log in or sign up <Icon name="arrow" /></span>
          </Link>
          <Link to="/business/login" className="rcard">
            <span className="big">02</span>
            <h2>I run a food business</h2>
            <p>Manage orders, payments, stock and your menu from one dashboard.</p>
            <span className="go">Log in or register <Icon name="arrow" /></span>
          </Link>
        </div>
      </div>
      <p className="eyebrow" style={{ margin: 0 }}>Just looking? <Link to="/home">Browse stalls without an account</Link></p>
    </div>
  )
}

export function FullPageLoading() { return <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}><Spinner /></div> }
