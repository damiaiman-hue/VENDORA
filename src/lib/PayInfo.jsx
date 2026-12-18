import { useState } from 'react'
import { Icon } from './ui.jsx'

// What a student sees after choosing a payment method: the stall's own QR and account details.
export default function PayInfo({ vendor, method, delivery }) {
  const [copied, setCopied] = useState(false)
  if (method === 'Cash on pickup')
    return <div className="payinfo"><p className="eyebrow">Cash</p><p>{delivery ? 'Pay the rider in cash when your food arrives.' : 'Pay in cash when you collect. The stall marks it paid.'}</p></div>
  const p = vendor?.payment_options?.[method]
  if (!p || !(p.qr_url || p.account_no))
    return <div className="payinfo"><p className="eyebrow">{method}</p><p className="muted">This stall has not added {method} details yet. Choose another method or message them on WhatsApp.</p></div>
  async function copy() {
    try { await navigator.clipboard.writeText(p.account_no.replace(/\s/g, '')); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* ignore */ }
  }
  return (
    <div className="payinfo">
      <p className="eyebrow">Pay with <b>{method}</b></p>
      <div className="payinfo-in">
        {p.qr_url && <img className="qr" src={p.qr_url} alt={`${method} QR code for ${vendor.name}`} />}
        <dl className="payfacts">
          {p.account_name && <div><dt>Account name</dt><dd>{p.account_name}</dd></div>}
          {p.bank && <div><dt>Bank</dt><dd>{p.bank}</dd></div>}
          {p.account_no && <div><dt>{method === "Touch 'n Go eWallet" ? 'Phone number' : 'Account number'}</dt><dd className="num">{p.account_no} <button type="button" className="btn btn-sm" onClick={copy}><Icon name="check" size={14} />{copied ? 'Copied' : 'Copy'}</button></dd></div>}
        </dl>
      </div>
      <p className="field-h">Pay the exact total, then tap "I have paid" on My Orders. The stall marks it paid once the money arrives.</p>
    </div>
  )
}
