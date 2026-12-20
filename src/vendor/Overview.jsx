import { useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Link } from '../lib/router.jsx'
import { Avatar, ConfirmDialog, Empty, Icon, PayPill, Pill, StatusPill, useToast } from '../lib/ui.jsx'
import { isDelivery, isToday, money, orderNo, owes, salesSummary, stockState, timeOf } from '../lib/util.js'
import { useVendorData } from './data.jsx'
import SetupGuide from './SetupGuide.jsx'

export default function VendorOverview() {
  const { vendor, profile, refresh } = useAuth()
  const toast = useToast()
  const [askCustomer, setAskCustomer] = useState(false)
  async function turnOnCustomer() {
    try { await api.enableCustomerAccess(); await refresh(); setAskCustomer(false); toast('You can now order food as a customer with this login') }
    catch (e) { toast(e.message, 'err') }
  }
  const { orders, inventory } = useVendorData()
  const today = orders.filter((o) => isToday(o.created_at))
  const live = today.filter((o) => o.status !== 'Cancelled')
  const sales = live.reduce((a, o) => a + Number(o.total), 0)
  const pending = orders.filter((o) => o.status === 'Pending').length
  const unpaid = orders.filter(owes)
  const low = inventory.filter((i) => stockState(i) !== 'ok')
  const sum = salesSummary(orders)
  const bestMax = sum.best[0]?.qty || 1

  return (
    <div className="stack" style={{ gap: 32 }}>
      <div className="vhead">
        <div><p className="eyebrow">NO. 01 · <b>GOOD DAY</b></p><h1>Good day, {vendor.name}</h1><p className="sub">Here is how today is going.</p></div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Link to={'/shop/' + vendor.id} className="btn"><Icon name="store" />See your shop as a customer</Link>
          {profile?.is_customer
            ? <Link to="/explore" className="btn">Order as a customer</Link>
            : <button className="btn" onClick={() => setAskCustomer(true)}>Order food with this login</button>}
        </div>
      </div>
      {askCustomer && <ConfirmDialog title="Order food with this login?" confirmLabel="Yes, switch it on" cancelLabel="Not now" onCancel={() => setAskCustomer(false)} onConfirm={turnOnCustomer}><p>Your business account stays as it is. You will also be able to browse stalls and order food as a customer with the same email and password. Customers cannot open your business dashboard.</p></ConfirmDialog>}
      <SetupGuide />
      <div className="stats">
        <div className="stat"><span>Today's sales</span><b className="num">{money(sales)}</b><small>{live.length} orders, not cancelled</small></div>
        <div className="stat"><span>Total orders today</span><b className="num">{today.length}</b></div>
        <Link to="/business/orders" className={'stat' + (pending ? ' warn' : '')} style={{ textDecoration: 'none', color: 'inherit' }}><span>Pending orders</span><b className="num">{pending}</b><small>Waiting for you</small></Link>
        <Link to="/business/payments" className={'stat' + (unpaid.length ? ' warn' : '')} style={{ textDecoration: 'none', color: 'inherit' }}><span>Unpaid orders</span><b className="num">{unpaid.length}</b><small>{money(unpaid.reduce((a, o) => a + Number(o.total), 0))} to collect</small></Link>
        <Link to="/business/inventory" className={'stat' + (low.length ? ' warn' : '')} style={{ textDecoration: 'none', color: 'inherit' }}><span>Low-stock alerts</span><b className="num">{low.length}</b><small>{low.length ? low.slice(0, 2).map((i) => i.name).join(', ') : 'All stocked up'}</small></Link>
      </div>
      <section className="pagegrid">
        <div className="card">
          <div className="row between" style={{ marginBottom: 8 }}><h3>Sales summary</h3><Link to="/business/reports" className="small">Full report</Link></div>
          <div className="irow"><span>Today</span><span className="num"><b>{money(sum.today.total)}</b> <span className="muted small">· {sum.today.count} orders</span></span></div>
          <div className="irow"><span>Last 7 days</span><span className="num"><b>{money(sum.week.total)}</b> <span className="muted small">· {sum.week.count} orders</span></span></div>
          <div className="irow total"><span>{sum.monthName} so far</span><span className="num"><b>{money(sum.month.total)}</b> <span className="muted small">· {sum.month.count} orders</span></span></div>
        </div>
        <div className="card">
          <div className="row between" style={{ marginBottom: 8 }}><h3>Best sellers in {sum.monthName}</h3></div>
          {sum.best.length === 0 ? <p className="muted">No sales yet this month.</p> : sum.best.slice(0, 4).map((b) => <div className="hbar" key={b.name}><span className="ellip">{b.name}</span><span className="t"><i style={{ width: (b.qty / bestMax) * 100 + '%' }} /></span><b className="num">{b.qty}</b></div>)}
        </div>
      </section>
      <section>
        <div className="row between" style={{ marginBottom: 12 }}><h2>Latest orders</h2><Link to="/business/orders">View all</Link></div>
        <div className="card card-flush list">
          {orders.length === 0 ? <Empty title="No orders yet">Orders from students will appear here the moment they are placed.</Empty>
            : orders.slice(0, 5).map((o) => (
              <Link key={o.id} to="/business/orders" className="lrow">
                <div className="who"><Avatar name={o.customer_name} size={36} /><span><b>{o.customer_name}</b><span className="muted small">{orderNo(o)} · {timeOf(o.created_at)}</span></span></div>
                <span className="items">{o.order_items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</span>
                <b className="amt">{money(o.total)}</b>
                <span className="pills">{isDelivery(o) && <Pill tone="orange">Delivery</Pill>}<PayPill order={o} /><StatusPill status={o.status} delivery={isDelivery(o)} /></span>
              </Link>
            ))}
        </div>
      </section>
    </div>
  )
}
