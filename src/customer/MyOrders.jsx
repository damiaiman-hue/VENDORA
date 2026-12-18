import { useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { useLoad } from '../lib/hooks.js'
import { Link } from '../lib/router.jsx'
import PayInfo from '../lib/PayInfo.jsx'
import { Empty, ErrorNote, Icon, Modal, PayPill, Pill, Spinner, StatusPill, useToast } from '../lib/ui.jsx'
import { dayOf, isDelivery, money, orderNo, timeOf, waLink } from '../lib/util.js'

const STEPS = ['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Completed']
const STEP_LABEL = { Pending: 'Placed', Confirmed: 'Confirmed', Preparing: 'Preparing', 'Ready for Pickup': 'Ready', Completed: 'Collected' }
const STEP_LABEL_DELIVERY = { ...STEP_LABEL, 'Ready for Pickup': 'On the way', Completed: 'Delivered' }

function OrderCard({ o, reload }) {
  const toast = useToast()
  const [paying, setPaying] = useState(false)
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const step = STEPS.indexOf(o.status)
  const needsOnlinePay = o.payment_status === 'unpaid' && o.payment_method !== 'Cash on pickup' && o.status !== 'Cancelled'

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
      <div>
        {o.order_items.map((i) => <div className="irow" key={i.id}><span>{i.quantity}× {i.name}</span><span className="muted num">{money(i.price * i.quantity)}</span></div>)}
        {Number(o.delivery_fee) > 0 && <div className="irow"><span className="muted">Delivery fee</span><span className="muted num">{money(o.delivery_fee)}</span></div>}
        <div className="irow total"><span>Total</span><span className="price">{money(o.total)}</span></div>
      </div>
      <p className="muted small">{isDelivery(o) ? `Delivery to ${o.delivery_address}` : 'Pickup'} · {o.pickup_time} · {o.payment_method}</p>
      {o.status === 'Ready for Pickup' && <div className="note note-ok"><Icon name="check" />{isDelivery(o) ? `Your food is on its way to ${o.delivery_address}.` : `Your food is ready. Collect it at ${o.vendors?.location || 'the stall'}.`}</div>}
      <div className="row">
        {needsOnlinePay && !o.payment_claimed && <button className="btn btn-sm btn-primary" onClick={() => setPaying(true)}>I have paid</button>}
        {needsOnlinePay && o.payment_claimed && <span className="muted small">Waiting for the stall to confirm your payment.</span>}
        {o.status === 'Pending' && <button className="btn btn-sm btn-danger" disabled={busy} onClick={() => run(() => api.cancelMyOrder(o.id), 'Order cancelled')}>Cancel order</button>}
        {o.vendors?.whatsapp && <a className="btn btn-sm btn-wa" target="_blank" rel="noopener noreferrer" href={waLink(o.vendors.whatsapp, `Hi, this is about my order ${orderNo(o)} from Vendora.`)}><Icon name="wa" size={16} />Message stall</a>}
      </div>
      {paying && (
        <Modal title="Tell the stall you have paid" onClose={() => setPaying(false)}
          footer={<><button className="btn" onClick={() => setPaying(false)}>Back</button><button className="btn btn-primary" disabled={busy} onClick={() => run(() => api.claimPayment(o.id, ref), 'Sent. The stall will confirm your payment.')}>Send to stall</button></>}>
          <p>Pay {money(o.total)} to {o.vendors?.name} using {o.payment_method}. This does not mark the order as paid. The stall does that after checking the money arrived.</p>
          <PayInfo vendor={o.vendors} method={o.payment_method} delivery={isDelivery(o)} />
          <label className="field"><span className="field-l">Reference number (optional)</span><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
        </Modal>
      )}
    </article>
  )
}

export default function MyOrdersPage() {
  const { user, profile, loading: authLoading } = useAuth()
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
        : <div className="stack">{data.map((o) => <OrderCard key={o.id} o={o} reload={reload} />)}</div>}
    </section>
  )
}
