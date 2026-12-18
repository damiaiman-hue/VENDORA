import { useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Field, ImagePicker, useToast } from '../lib/ui.jsx'

const METHODS = [
  { key: 'DuitNow QR', qr: true, bank: true, no: 'Account number' },
  { key: "Touch 'n Go eWallet", qr: true, bank: false, no: 'Phone number' },
  { key: 'Online Banking (FPX)', qr: false, bank: true, no: 'Account number' },
]

// Vendors add the QR and bank details students pay to. Students see only the method they pick at checkout.
export default function PaymentSetup() {
  const { vendor, refresh } = useAuth()
  const toast = useToast()
  const [opts, setOpts] = useState(() => JSON.parse(JSON.stringify(vendor.payment_options || {})))
  const [files, setFiles] = useState({})
  const [busy, setBusy] = useState(false)
  const set = (m, k, v) => setOpts({ ...opts, [m]: { ...(opts[m] || {}), [k]: v } })
  async function save(e) {
    e.preventDefault(); setBusy(true)
    try {
      const out = { ...opts }
      for (const [m, file] of Object.entries(files)) out[m] = { ...(out[m] || {}), qr_url: await api.uploadImage(file, 'qr') }
      await api.updateVendor({ payment_options: out }); await refresh(); setFiles({}); toast('Payment details saved')
    } catch (x) { toast(x.message, 'err') } finally { setBusy(false) }
  }
  return (
    <form className="stack" onSubmit={save}>
      <div className="note">Upload your own QR and account details. Students only see the method they choose at checkout. Methods you leave empty are hidden from students. Cash is always offered.</div>
      {METHODS.map((m) => {
        const o = opts[m.key] || {}
        return (
          <div className="card form" key={m.key}>
            <h3>{m.key}</h3>
            {m.qr && <ImagePicker name="QR" preview={o.qr_url} label={o.qr_url ? 'Replace QR' : 'Upload QR image'} onPick={(f) => setFiles({ ...files, [m.key]: f })} />}
            <div className="grid2">
              <Field label="Account name"><input className="input" value={o.account_name || ''} onChange={(e) => set(m.key, 'account_name', e.target.value)} /></Field>
              {m.bank && <Field label="Bank"><input className="input" value={o.bank || ''} onChange={(e) => set(m.key, 'bank', e.target.value)} placeholder="e.g. Maybank" /></Field>}
              <Field label={m.no}><input className="input" value={o.account_no || ''} onChange={(e) => set(m.key, 'account_no', e.target.value)} /></Field>
            </div>
            {(o.qr_url || o.account_no) && <button type="button" className="btn btn-sm btn-danger" style={{ alignSelf: 'flex-start' }} onClick={() => { const n = { ...opts }; delete n[m.key]; setOpts(n); const f = { ...files }; delete f[m.key]; setFiles(f) }}>Remove {m.key}</button>}
          </div>
        )
      })}
      <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={busy}>{busy ? 'Saving…' : 'Save payment details'}</button>
    </form>
  )
}
