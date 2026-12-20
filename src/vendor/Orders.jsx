import { useState } from 'react'
import * as api from '../lib/api.js'
import { Avatar, ConfirmDialog, ImagePicker, Empty, ErrorNote, Field, Icon, Modal, PayPill, Pill, Spinner, StatusPill, useToast } from '../lib/ui.jsx'
import ProofImage from '../lib/ProofImage.jsx'
import { owes, etaText, fmtWhen, fmtClock, isDelivery, money, nextLabel, orderNo, zoneShort, PAY_METHODS, phoneShow, STATUSES, timeOf, waLink, dayOf } from '../lib/util.js'
import { useAuth } from '../lib/auth.jsx'
import { useVendorData } from './data.jsx'

const REJECT_REASONS = ['The amount is wrong', 'The receipt is unclear', 'I have not received the money', 'Other']
export function ConfirmPaymentModal({ order, onClose, onDone }) {
  const toast = useToast()
  const [method, setMethod] = useState(order.payment_method)
  const [ref, setRef] = useState(order.payment_ref || '')
  const [busy, setBusy] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [why, setWhy] = useState(REJECT_REASONS[0])
  const [more, setMore] = useState('')
  async function go() {
    setBusy(true)
    try { await api.confirmPayment(order.id, method, ref); toast(`Payment of ${money(order.total)} verified`); onDone(); onClose() }
    catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }
  async function reject() {
    setBusy(true)
    try { await api.rejectPayment(order.id, why + (more.trim() ? ': ' + more.trim() : '')); toast('Receipt rejected. The student can submit it again.'); onDone(); onClose() }
    catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }
  const canReject = order.payment_claimed && order.payment_status === 'unpaid'
  return (
    <Modal title={order.payment_claimed ? 'Review receipt' : 'Verify payment'} onClose={onClose} footer={rejecting
      ? <><button className="btn" onClick={() => setRejecting(false)}>Back</button><button className="btn btn-solid-danger" disabled={busy} onClick={reject}>Reject receipt</button></>
      : <><button className="btn" onClick={onClose}>Not yet</button>{canReject && <button className="btn btn-danger" onClick={() => setRejecting(true)}>Reject</button>}<button className="btn btn-primary" disabled={busy} onClick={go}><Icon name="check" size={16} />Verify payment</button></>}>
      <div className="row" style={{ gap: 8 }}><PayPill order={order} /><span className="muted small">{order.payment_method}</span></div>
      {order.payment_status === 'rejected' && <div className="note"><Icon name="alert" />Rejected earlier: {order.payment_reject_reason}. Waiting for the student to submit again.</div>}
      {!rejecting && <div className="note">Only verify after the money is in your DuitNow, TNG or bank app, or you hold the cash. Students cannot mark orders as paid.</div>}
      {order.payment_proof && <div><p className="eyebrow">Receipt from student</p><ProofImage path={order.payment_proof} /></div>}
      <dl className="kv"><dt>Student</dt><dd>{order.customer_name}</dd><dt>Order</dt><dd>{orderNo(order)}</dd><dt>Amount</dt><dd className="price" style={{ fontSize: 20 }}>{money(order.total)}</dd>{order.payment_claimed && <><dt>Student says</dt><dd>{order.payment_ref || 'Paid (no reference given)'}</dd></>}</dl>
      {rejecting ? (
        <div className="stack" style={{ gap: 10 }}>
          <Field label="Why are you rejecting it?"><select className="input" value={why} onChange={(e) => setWhy(e.target.value)}>{REJECT_REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Message to the student (optional)"><input className="input" value={more} onChange={(e) => setMore(e.target.value)} placeholder="e.g. Please pay RM 12.50" /></Field>
        </div>
      ) : (
        <div className="grid2">
          <Field label="Received via"><select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select></Field>
          <Field label="Reference (optional)"><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
        </div>
      )}
    </Modal>
  )
}

function OrderModal({ id, onClose }) {
  const { vendor } = useAuth()
  const { orders, reload } = useVendorData()
  const toast = useToast()
  const [pay, setPay] = useState(false)
  const [busy, setBusy] = useState(false)
  const [askCancel, setAskCancel] = useState(false)
  const [askPaid, setAskPaid] = useState(false)
  const [askPhoto, setAskPhoto] = useState(false)
  const [dPhoto, setDPhoto] = useState(null)
  const [dErr, setDErr] = useState('')
  const o = orders.find((x) => x.id === id)
  if (!o) return null
  const first = o.customer_name.split(' ')[0]
  const items = o.order_items.map((i) => `${i.quantity}x ${i.name}`).join(', ')
  const dlv = isDelivery(o)
  const templates = [
    ['Confirmed', `Salam ${first}, this is ${vendor.name}. Your order ${orderNo(o)} (${items}) totalling ${money(o.total)} is confirmed. Estimated ${dlv ? 'delivery' : 'ready'} time: ${etaText(o)}. Terima kasih!`],
    dlv ? ['On the way', `Hi ${first}, your order ${orderNo(o)} from ${vendor.name} is on its way to ${o.delivery_zone}, ${o.delivery_address}. Terima kasih!`]
      : ['Ready', `Hi ${first}, your order ${orderNo(o)} is ready for pickup at ${vendor.name}, ${vendor.location}. Terima kasih!`],
    ...(owes(o) ? [['Payment reminder', `Hi ${first}, a reminder that order ${orderNo(o)} (${money(o.total)}) is not paid yet. You can pay via ${o.payment_method}. Terima kasih!`]] : []),
  ]
  const wa = o.customer_whatsapp || o.customer_phone

  async function status(s) {
    setBusy(true)
    try { await api.setOrderStatus(o.id, s); toast(`${orderNo(o)} is now ${s}`); await reload() } catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }
  const next = nextLabel(o)
  // Before an order is marked ready, make sure the vendor has checked the money.
  function advance() {
    if (next[0] === 'Ready for Pickup' && owes(o)) setAskPaid(true)
    else if (next[0] === 'Completed' && dlv && !o.delivery_photo) { setDErr(''); setAskPhoto(true) }
    else status(next[0])
  }
  async function deliver() {
    if (!dPhoto) { setDErr('Add a photo of where you left the food first.'); return }
    setBusy(true)
    try { await api.setDeliveryPhoto(o.id, dPhoto); await api.setOrderStatus(o.id, 'Completed'); toast(`${orderNo(o)} is delivered`); setAskPhoto(false); await reload() }
    catch (e) { setDErr(e.message) } finally { setBusy(false) }
  }
  async function verifyThenAdvance() {
    setBusy(true)
    try { await api.confirmPayment(o.id, o.payment_method, o.payment_ref || ''); await api.setOrderStatus(o.id, next[0]); toast(`Payment verified. ${orderNo(o)} is now ${next[0]}`); setAskPaid(false); await reload() }
    catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }
  return (
    <Modal wide title={`Order ${orderNo(o)}`} onClose={onClose}>
      <div className="row" style={{ gap: 6 }}><span className="collect sm" title="Collection number"><small>Collection no.</small><b>{o.collection_code}</b></span><Pill tone="orange">{dlv ? 'Delivery' : 'Pickup'}</Pill><StatusPill status={o.status} delivery={dlv} /><PayPill order={o} /></div>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Avatar name={o.customer_name} size={44} />
        <div style={{ minWidth: 0 }}><b>{o.customer_name}</b><div className="muted small">{phoneShow(wa)} · {dayOf(o.created_at)}, {timeOf(o.created_at)}</div></div>
      </div>
      <div>
        <p className="eyebrow">Message on WhatsApp</p>
        <div className="row" style={{ gap: 8 }}>{templates.map(([label, text]) => <a key={label} className="btn btn-sm btn-wa-o" target="_blank" rel="noopener noreferrer" href={waLink(wa, text)}><Icon name="wa" size={14} />{label}</a>)}</div>
      </div>
      <div>
        <p className="eyebrow">Items</p>
        {o.order_items.map((i) => <div className="irow" key={i.id}><span>{i.quantity}× {i.name}</span><span className="num">{money(i.price * i.quantity)}</span></div>)}
        {Number(o.delivery_fee) > 0 && <div className="irow"><span className="muted">Delivery fee</span><span className="num">{money(o.delivery_fee)}</span></div>}
        <div className="irow total"><span>Total</span><span className="num">{money(o.total)}</span></div>
      </div>
      {o.payment_proof && <div><p className="eyebrow">Payment proof from student</p><ProofImage path={o.payment_proof} /></div>}
      <div className="facts">
        {o.scheduled_for ? <div><p className="eyebrow">Booked pickup</p><b>{fmtWhen(o.scheduled_for)}</b></div> : <div><p className="eyebrow">Estimate</p><b>{etaText(o)}</b></div>}
        {dlv && <div><p className="eyebrow">Deliver to</p><b>{zoneShort(o.delivery_zone)} · {o.delivery_address}</b></div>}
        <div><p className="eyebrow">Payment</p><b>{o.payment_method}</b></div>
        <div><p className="eyebrow">Reference</p><b>{o.payment_ref || 'Not confirmed'}</b></div>
        <div><p className="eyebrow">Stock</p><b>{o.stock_deducted ? 'Deducted' : 'Not deducted'}</b></div>
        {o.note && <div><p className="eyebrow">Note</p><b>{o.note}</b></div>}
      </div>
      <div className="row" style={{ gap: 8 }}>
        {next && <button className="btn btn-primary" disabled={busy} onClick={advance}>{next[1]}<Icon name="arrow" size={16} /></button>}
        {owes(o) && <button className="btn" onClick={() => setPay(true)}><Icon name="check" size={16} />{o.payment_claimed ? 'Review receipt' : 'Verify payment'}</button>}
        {!['Completed', 'Cancelled'].includes(o.status) && <button className="btn btn-danger" disabled={busy} onClick={() => setAskCancel(true)}>Cancel order</button>}
      </div>
      {o.delivery_photo && <div><p className="eyebrow">Where you left the food</p><ProofImage path={o.delivery_photo} alt="Where the food was left" /></div>}
      {askPhoto && (
        <Modal title="Mark as delivered" onClose={() => setAskPhoto(false)} footer={<>
          <button className="btn" disabled={busy} onClick={() => setAskPhoto(false)}>Back</button>
          <button className="btn btn-primary" disabled={busy} onClick={deliver}><Icon name="check" size={16} />Mark delivered</button></>}>
          <p>Take a photo of where you left the food for {first}. They will see it on their order, so they know where to find it.</p>
          <ImagePicker preview={null} name="Photo" label={dPhoto ? 'Change photo' : 'Add photo'} onPick={(f) => { setDPhoto(f); setDErr('') }} />
          {dErr && <span className="field-e" role="alert"><Icon name="alert" size={14} />{dErr}</span>}
        </Modal>
      )}
      {pay && <ConfirmPaymentModal order={o} onClose={() => setPay(false)} onDone={reload} />}
      {askPaid && (
        <Modal title="Verify if payment has gone through" onClose={() => setAskPaid(false)} footer={<>
          <button className="btn" disabled={busy} onClick={() => setAskPaid(false)}>Not yet</button>
          <button className="btn" disabled={busy} onClick={() => { setAskPaid(false); status(next[0]) }}>Mark ready anyway</button>
          <button className="btn btn-primary" disabled={busy} onClick={verifyThenAdvance}><Icon name="check" size={16} />Yes, payment received</button></>}>
          <p>Before you mark {orderNo(o)} as ready, check that {money(o.total)} has arrived{o.payment_method === 'Cash on pickup' ? ', or that you will collect the cash when they pick it up' : ` in your ${o.payment_method} app or bank account`}.</p>
          {o.payment_proof ? <div><p className="eyebrow">Receipt from {first}</p><ProofImage path={o.payment_proof} /></div> : o.payment_method !== 'Cash on pickup' && <div className="note"><Icon name="alert" />No receipt photo has been sent for this order yet.</div>}
        </Modal>
      )}
      {askCancel && (
        <ConfirmDialog title="Cancel this order?" danger confirmLabel="Yes, cancel order" cancelLabel="Keep order" busy={busy} onCancel={() => setAskCancel(false)}
          onConfirm={async () => { await status('Cancelled'); setAskCancel(false) }}>
          <p>This tells {first} the order is cancelled{o.stock_deducted ? ' and puts the used ingredients back into your stock' : ''}.{o.payment_status === 'paid' ? ' They have already paid, so you will need to refund them.' : ''}</p>
        </ConfirmDialog>
      )}
    </Modal>
  )
}

const TABS = [['active', 'Active'], ['Pending', 'Pending'], ['Preparing', 'Preparing'], ['Ready for Pickup', 'Ready'], ['Completed', 'Completed'], ['Cancelled', 'Cancelled']]
const inTab = (o, t) => (t === 'active' ? !['Completed', 'Cancelled'].includes(o.status) : t === 'Preparing' ? ['Confirmed', 'Preparing'].includes(o.status) : o.status === t)

export default function VendorOrders() {
  const { orders, loading, error, reload } = useVendorData()
  const [tab, setTab] = useState('active')
  const [open, setOpen] = useState(null)
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const list = orders.filter((o) => inTab(o, tab) && (!needle || `${o.customer_name} ${orderNo(o)} ${o.collection_code}`.toLowerCase().includes(needle)))
  return (
    <div className="stack">
      <div className="vhead"><div><p className="eyebrow">NO. 02 · <b>ORDERS</b></p><h1>Orders</h1><p className="sub">Students' orders arrive here. Open one to update it or message the student.</p></div></div>
      {error && <ErrorNote onRetry={reload}>{error}</ErrorNote>}
      <label className="searchbox"><Icon name="search" size={16} /><input className="input" type="search" placeholder="Search by name, order or collection number" aria-label="Search orders" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="tabs" role="group" aria-label="Order status">{TABS.map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}<small>{orders.filter((o) => inTab(o, k)).length}</small></button>)}</div>
      <div className="card card-flush list">
        {loading ? <Spinner /> : list.length === 0 ? <Empty title="Nothing here">{needle ? 'No orders match your search.' : 'No orders in this tab.'}</Empty>
          : list.map((o) => (
            <button key={o.id} className="lrow" onClick={() => setOpen(o.id)}>
              <div className="who"><Avatar name={o.customer_name} size={40} /><span><b>{o.customer_name}</b><span className="muted small">{orderNo(o)} · <b className="code">{o.collection_code}</b> · {isDelivery(o) ? 'delivery to ' + zoneShort(o.delivery_zone) : o.scheduled_for ? 'pickup ' + fmtClock(o.scheduled_for) : 'pickup'}</span></span></div>
              <span className="items">{o.order_items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</span>
              <b className="amt">{money(o.total)}</b>
              <span className="pills">{isDelivery(o) && <Pill tone="orange">Delivery</Pill>}{o.scheduled_for && <Pill tone="amber">Booked</Pill>}<PayPill order={o} /><StatusPill status={o.status} delivery={isDelivery(o)} /></span>
            </button>
          ))}
      </div>
      {open && <OrderModal id={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
