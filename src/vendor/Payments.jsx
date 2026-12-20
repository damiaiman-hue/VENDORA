import { useState } from 'react'
import * as api from '../lib/api.js'
import { ConfirmDialog, Empty, Icon, PayPill, Spinner, useToast } from '../lib/ui.jsx'
import { dayOf, money, orderNo, owes, payState, timeOf } from '../lib/util.js'
import { useVendorData } from './data.jsx'
import { ConfirmPaymentModal } from './Orders.jsx'
import PaymentSetup from './PaymentSetup.jsx'

export default function VendorPayments() {
  const { orders, events, loading, reload } = useVendorData()
  const toast = useToast()
  const [tab, setTab] = useState(null)
  const [pay, setPay] = useState(null)
  const [askRefund, setAskRefund] = useState(null)
  const live = orders.filter((o) => o.status !== 'Cancelled')
  const unpaid = live.filter(owes)
  const submitted = unpaid.filter((o) => payState(o) === 'submitted')
  const awaiting = unpaid.filter((o) => payState(o) !== 'submitted')   // awaiting payment, or rejected and waiting for a new receipt
  const paid = live.filter((o) => o.payment_status === 'paid')
  const refunds = orders.filter((o) => o.status === 'Cancelled' && o.payment_status === 'paid')
  const sum = (l) => l.reduce((a, o) => a + Number(o.total), 0)
  const target = pay && orders.find((o) => o.id === pay)

  async function refund(o) {
    try { await api.markRefunded(o.id); toast('Refund recorded'); reload() } catch (e) { toast(e.message, 'err') } finally { setAskRefund(null) }
  }
  const cur = tab || (submitted.length ? 'review' : 'awaiting')
  const rows = cur === 'review' ? submitted : cur === 'awaiting' ? awaiting : cur === 'paid' ? paid : []
  return (
    <div className="stack">
      <div className="vhead"><div><p className="eyebrow">NO. 03 · <b>PAYMENTS</b></p><h1>Payments</h1><p className="sub">An order only counts as paid after you verify the money arrived.</p></div></div>
      <div className="stats">
        <div className="stat"><span>Payments received</span><b className="num">{money(sum(paid))}</b><small>{paid.length} verified</small></div>
        <div className={'stat' + (unpaid.length ? ' warn' : '')}><span>Outstanding</span><b className="num">{money(sum(unpaid))}</b><small>{submitted.length} to review · {awaiting.length} awaiting payment</small></div>
        <div className="stat"><span>Refunds due</span><b className="num">{money(sum(refunds))}</b><small>{refunds.length} cancelled but paid</small></div>
      </div>
      <div className="tabs" role="group" aria-label="Payments">
        {[['review', 'Receipts to review', submitted.length], ['awaiting', 'Awaiting payment', awaiting.length], ['paid', 'Verified', paid.length], ['history', 'Transaction history', events.length], ['setup', 'QR and bank details', '']].map(([k, l, n]) => <button key={k} aria-pressed={cur === k} onClick={() => setTab(k)}>{l}<small>{n}</small></button>)}
      </div>
      {cur === 'setup' ? <PaymentSetup /> : loading ? <Spinner /> : cur === 'history' ? (
        <div className="stack">
          {refunds.length > 0 && <div className="card"><h3 style={{ marginBottom: 8 }}>Refunds due</h3>{refunds.map((o) => <div className="row between" key={o.id} style={{ padding: '8px 0' }}><span>{o.customer_name} · {orderNo(o)} · {money(o.total)}</span><button className="btn btn-sm" onClick={() => setAskRefund(o)}>Mark refunded</button></div>)}</div>}
          <div className="card card-flush table-wrap">
            {events.length === 0 ? <Empty title="No transactions yet">Confirmed payments and refunds are listed here.</Empty> : (
              <table><thead><tr><th>When</th><th>Order</th><th>Type</th><th>Method</th><th>Reference</th><th className="r">Amount</th></tr></thead><tbody>
                {events.map((e) => { const o = orders.find((x) => x.id === e.order_id); return (
                  <tr key={e.id}><td>{dayOf(e.created_at)}, {timeOf(e.created_at)}</td><td>{o ? `${orderNo(o)} · ${o.customer_name}` : '—'}</td><td>{e.kind === 'refund' ? 'Refund' : 'Payment'}</td><td>{e.method}</td><td className="muted">{e.reference}</td><td className="r num"><b style={{ color: e.kind === 'refund' ? 'var(--red)' : 'var(--green)' }}>{e.kind === 'refund' ? '-' : '+'}{money(e.amount)}</b></td></tr>) })}
              </tbody></table>)}
          </div>
        </div>
      ) : (
        <div className="card card-flush table-wrap">
          {rows.length === 0 ? <Empty title={cur === 'review' ? 'No receipts to review' : cur === 'awaiting' ? 'Nothing waiting for payment' : 'No verified payments yet'}>{cur === 'review' ? 'When a student submits a payment receipt it appears here for you to verify or reject.' : cur === 'awaiting' ? 'Orders that have not been paid yet will be listed here.' : 'Payments you verify will show here.'}</Empty> : (
            <table><thead><tr><th>Student</th><th>Order</th><th>Method</th><th>Status</th><th className="r">Amount</th><th /></tr></thead><tbody>
              {rows.map((o) => (
                <tr key={o.id}><td><b>{o.customer_name}</b></td><td className="num">{orderNo(o)}</td><td>{o.payment_method}</td><td><PayPill order={o} />{o.payment_proof && <span className="small" style={{ marginLeft: 6, color: 'var(--green)' }}>Receipt attached</span>}{o.payment_status === 'rejected' && <div className="muted small" style={{ marginTop: 4 }}>{o.payment_reject_reason}</div>}</td><td className="r num"><b>{money(o.total)}</b></td>
                  <td className="r">{owes(o) ? <button className={'btn btn-sm' + (o.payment_claimed ? ' btn-primary' : '')} onClick={() => setPay(o.id)}><Icon name="check" size={16} />{o.payment_claimed ? 'Review' : 'Verify'}</button> : <span className="muted small">{o.payment_ref}</span>}</td></tr>
              ))}
            </tbody></table>)}
        </div>
      )}
      {askRefund && <ConfirmDialog title="Mark as refunded?" confirmLabel="Yes, I refunded them" onCancel={() => setAskRefund(null)} onConfirm={() => refund(askRefund)}><p>Only do this after you have sent {money(askRefund.total)} back to {askRefund.customer_name}. It is recorded in your transaction history.</p></ConfirmDialog>}
      {target && <ConfirmPaymentModal order={target} onClose={() => setPay(null)} onDone={reload} />}
    </div>
  )
}
