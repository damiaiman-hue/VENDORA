import { useEffect, useRef, useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { useLoad } from '../lib/hooks.js'
import { Link, useRouter } from '../lib/router.jsx'
import PayInfo from '../lib/PayInfo.jsx'
import EtaBanner from '../lib/Eta.jsx'
import ProofImage from '../lib/ProofImage.jsx'
import { ReorderButton } from './favState.jsx'
import { imageError } from '../lib/validate.js'
import { ConfirmDialog, Empty, ErrorNote, Icon, Modal, PayPill, Pill, shrinkImage, Spinner, StatusPill, useToast } from '../lib/ui.jsx'
import { dayOf, isDelivery, money, orderNo, timeOf, waLink } from '../lib/util.js'

const STEPS = ['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Completed']
const STEP_LABEL = { Pending: 'Placed', Confirmed: 'Confirmed', Preparing: 'Preparing', 'Ready for Pickup': 'Ready', Completed: 'Collected' }
const STEP_LABEL_DELIVERY = { ...STEP_LABEL, 'Ready for Pickup': 'On the way', Completed: 'Delivered' }

function OrderCard({ o, reload, autoPay }) {
  const toast = useToast()
  const [paying, setPaying] = useState(false)
  const asked = useRef(false)
  useEffect(() => {
    if (autoPay && !asked.current && (o.payment_status === 'unpaid' || o.payment_status === 'rejected') && o.payment_method !== 'Cash on pickup' && !o.payment_claimed && o.status !== 'Cancelled') { asked.current = true; setPaying(true) }
  }, [autoPay, o.payment_status, o.payment_method, o.payment_claimed, o.status])
  const [ref, setRef] = useState('')
  const [proof, setProof] = useState(null)
  const [proofPrev, setProofPrev] = useState(null)
  const [busy, setBusy] = useState(false)
  const [askCancel, setAskCancel] = useState(false)
  const [proofErr, setProofErr] = useState('')
  const step = STEPS.indexOf(o.status)
  const needsOnlinePay = (o.payment_status === 'unpaid' || o.payment_status === 'rejected') && o.payment_method !== 'Cash on pickup' && o.status !== 'Cancelled'

  const run = async (fn, msg) => {
    setBusy(true)
    try { await fn(); toast(msg); setPaying(false); reload() } catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }
  return (
    <article className="ocard">
      <div className="row between">
        <div><h3>{o.vendors?.name || 'Stall'}</h3><p className="muted small">{orderNo(o)} · {dayOf(o.created_at)}, {timeOf(o.created_at)}</p></div>
        <div className="row" style={{ gap: 6 }}><Pill tone="orange">{isDelivery(o) ? 'Delivery' : 'Pickup'}</Pill><StatusPill status={o.status} delivery={isDelivery(o)} /><PayPill order={o} /></div>
      </div>
      {o.status === 'Cancelled'
        ? <div className="note"><Icon name="alert" />This order was cancelled.{o.payment_status === 'paid' && ' Your payment will be refunded by the stall.'}</div>
        : <div className="track" aria-label={'Order status: ' + o.status}>{STEPS.map((s, i) => <div key={s} className={i <= step ? 'on' : ''}>{(isDelivery(o) ? STEP_LABEL_DELIVERY : STEP_LABEL)[s]}</div>)}</div>}
      {o.status !== 'Cancelled' && <div className="row between" style={{ alignItems: 'center' }}><div className="collect"><small>Collection no.</small><b>{o.collection_code}</b></div><p className="muted small" style={{ maxWidth: '24ch', textAlign: 'right' }}>{isDelivery(o) ? 'Tell the rider this number.' : 'Show this number at the stall.'}</p></div>}
      <EtaBanner order={o} />
      <div>
        {o.order_items.map((i) => <div className="irow" key={i.id}><span>{i.quantity}× {i.name}</span><span className="muted num">{money(i.price * i.quantity)}</span></div>)}
        {Number(o.delivery_fee) > 0 && <div className="irow"><span className="muted">Delivery fee</span><span className="muted num">{money(o.delivery_fee)}</span></div>}
        <div className="irow total"><span>Total</span><span className="price">{money(o.total)}</span></div>
      </div>
      <p className="muted small">{isDelivery(o) ? `Delivery to ${o.delivery_zone}, ${o.delivery_address}` : 'Pickup'} · {o.payment_method}</p>
      {o.delivery_photo && <div className="note note-ok" style={{ flexDirection: 'column', alignItems: 'stretch' }}><span><b>Delivered.</b> This is where the stall left your food:</span><ProofImage path={o.delivery_photo} alt="Where your food was left" what="photo" /></div>}
      {o.status === 'Ready for Pickup' && !isDelivery(o) && <div className="note note-ok"><Icon name="check" />Collect it at {o.vendors?.location || 'the stall'}.</div>}
      <div className="row">
        {o.payment_status === 'rejected' && o.status !== 'Cancelled' && <div className="note" style={{ flexBasis: '100%' }}><Icon name="alert" /><span><b>Receipt not accepted.</b> {o.payment_reject_reason}. Please check and send it again.</span></div>}
        {needsOnlinePay && !o.payment_claimed && <button className="btn btn-sm btn-primary" onClick={() => setPaying(true)}>{o.payment_status === 'rejected' ? 'Submit receipt again' : 'I have paid'}</button>}
        {needsOnlinePay && o.payment_claimed && <span className="muted small">Receipt sent. Waiting for the stall to verify it.</span>}
        {o.payment_proof && <details className="proofbox"><summary>Your receipt</summary><ProofImage path={o.payment_proof} /></details>}
        {o.status === 'Pending' && <button className="btn btn-sm btn-danger" disabled={busy} onClick={() => setAskCancel(true)}>Cancel order</button>}
        {['Completed', 'Cancelled'].includes(o.status) && <ReorderButton order={o} />}
        {o.vendors?.whatsapp && <a className="btn btn-sm btn-wa" target="_blank" rel="noopener noreferrer" href={waLink(o.vendors.whatsapp, `Hi, this is about my order ${orderNo(o)} from Vendora.`)}><Icon name="wa" size={16} />Message stall</a>}
      </div>
      {askCancel && (
        <ConfirmDialog title="Cancel this order?" danger confirmLabel="Yes, cancel order" cancelLabel="Keep my order" busy={busy} onCancel={() => setAskCancel(false)}
          onConfirm={async () => { await run(() => api.cancelMyOrder(o.id), 'Order cancelled'); setAskCancel(false) }}>
          <p>{o.vendors?.name} has not accepted <b>{orderNo(o)}</b> yet, so you can still cancel it. This cannot be undone.</p>
        </ConfirmDialog>
      )}
      {paying && (
        <Modal title="Pay for your order" onClose={() => setPaying(false)}
          footer={<><button className="btn" onClick={() => setPaying(false)}>Back</button><button className="btn btn-primary" disabled={busy} onClick={() => { if (!proof) { setProofErr('Add a photo of your receipt first. The stall needs it to confirm your payment.'); return } run(() => api.claimPayment(o.id, ref, proof), 'Sent. The stall will verify your payment.') }}>Send to stall</button></>}>
          <p>Pay {money(o.total)} to {o.vendors?.name} using {o.payment_method}. This does not mark the order as paid. The stall does that after checking the money arrived.</p>
          <PayInfo vendor={o.vendors} method={o.payment_method} delivery={isDelivery(o)} />
          <div className="field">
            <span className="field-l">Photo of your receipt (required)</span>
            <label className="btn btn-sm" style={{ alignSelf: 'flex-start', cursor: 'pointer' }}><Icon name="up" size={16} />{proof ? 'Change photo' : 'Upload receipt'}
              <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const bad = imageError(f); setProofErr(bad); if (bad) { setProof(null); setProofPrev(null); return } const small = await shrinkImage(f, 1200); setProof(small); setProofPrev(URL.createObjectURL(small)) }} /></label>
            {proofErr && <span className="field-e" role="alert"><Icon name="alert" size={14} />{proofErr}</span>}
            {proofPrev && <img className="proof-prev" src={proofPrev} alt="Your receipt" />}
            <p className="field-h">The stall checks this photo against their bank or e-wallet before confirming.</p>
          </div>
          <label className="field"><span className="field-l">Reference number (optional)</span><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
        </Modal>
      )}
    </article>
  )
}

export default function MyOrdersPage() {
  const { user, profile, loading: authLoading } = useAuth()
  const { query } = useRouter()
  const payId = query.get('pay')
  const ok = user && profile?.role === 'customer'
  const { data, loading, error, reload } = useLoad(() => (ok ? api.listMyOrders() : Promise.resolve([])), [ok], 8000)
  if (authLoading) return <Spinner />
  if (!ok) return <section className="section"><Empty title="Log in to see your orders"><Link to="/login?next=/orders" className="btn btn-primary">Log in</Link></Empty></section>
  return (
    <section className="section">
      <p className="eyebrow">Account / <b>Orders</b></p>
      <h1 style={{ marginBottom: 8 }}>My <em>orders</em></h1>
      <p className="muted" style={{ marginBottom: 28 }}>Status and payment update here automatically.</p>
      {loading ? <Spinner /> : error ? <ErrorNote onRetry={reload}>{error}</ErrorNote>
        : data.length === 0 ? <Empty title="No orders yet"><Link to="/explore">Order your first meal</Link></Empty>
        : <div className="stack">{data.map((o) => <OrderCard key={o.id} o={o} reload={reload} autoPay={payId === o.id} />)}</div>}
    </section>
  )
}
