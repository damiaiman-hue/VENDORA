import { useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Link, useRouter } from '../lib/router.jsx'
import { Empty, ErrorNote, Field, Spinner, useToast } from '../lib/ui.jsx'

export default function AccountPage() {
  const { user, profile, loading, refresh, logout } = useAuth()
  const { navigate } = useRouter()
  const toast = useToast()
  const [f, setF] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (loading) return <Spinner />
  if (!user || profile?.role !== 'customer') return <section className="section"><Empty title="Log in to manage your account"><Link to="/login?next=/account" className="btn btn-primary">Log in</Link></Empty></section>
  const form = f || { full_name: profile.full_name, phone: profile.phone, whatsapp: profile.whatsapp }
  const set = (k) => (e) => setF({ ...form, [k]: e.target.value })

  async function save(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await api.updateProfile(form); await refresh(); toast('Account saved') } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <section className="section" style={{ maxWidth: 520 }}>
      <p className="eyebrow">Account / <b>Profile</b></p>
      <h1 style={{ marginBottom: 28 }}>My <em>account</em></h1>
      <form className="card form" onSubmit={save}>
        <Field label="Email"><input className="input" value={user.email} disabled /></Field>
        <Field label="Full name"><input className="input" required value={form.full_name} onChange={set('full_name')} /></Field>
        <Field label="Phone number"><input className="input" type="tel" required value={form.phone} onChange={set('phone')} /></Field>
        <Field label="WhatsApp number" hint="Stalls use this to message you about orders."><input className="input" type="tel" required value={form.whatsapp} onChange={set('whatsapp')} /></Field>
        {err && <ErrorNote>{err}</ErrorNote>}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
      <button className="btn" style={{ marginTop: 16 }} onClick={async () => { await logout(); navigate('/') }}>Log out</button>
    </section>
  )
}
