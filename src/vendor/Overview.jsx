import { useAuth } from '../lib/auth.jsx'
import { Link } from '../lib/router.jsx'
import { Avatar, Empty, Icon, PayPill, Pill, StatusPill } from '../lib/ui.jsx'
import { isDelivery, isToday, money, orderNo, stockState, timeOf } from '../lib/util.js'
import { useVendorData } from './data.jsx'

export default function VendorOverview() {
  const { vendor } = useAuth()
  const { orders, inventory } = useVendorData()
  const today = orders.filter((o) => isToday(o.created_at))
  const live = today.filter((o) => o.status !== 'Cancelled')
  const sales = live.reduce((a, o) => a + Number(o.total), 0)
  const pending = orders.filter((o) => o.status === 'Pending').length
  const unpaid = orders.filter((o) => o.status !== 'Cancelled' && o.payment_status === 'unpaid')
  const low = inventory.filter((i) => stockState(i) !== 'ok')

  return (
    <div className="stack" style={{ gap: 32 }}>
      <div className="vhead">
        <div><p className="eyebrow">NO. 01 · <b>GOOD DAY</b></p><h1>Good day, {vendor.name}</h1><p className="sub">Here is how today is going.</p></div>
        <Link to={'/shop/' + vendor.id} className="btn"><Icon name="store" />See your shop as a student</Link>
      </div>
      <div className="stats">
        <div className="stat"><span>Today's sales</span><b className="num">{money(sales)}</b><small>{live.length} orders, not cancelled</small></div>
        <div className="stat"><span>Total orders today</span><b className="num">{today.length}</b></div>
        <Link to="/business/orders" className={'stat' + (pending ? ' warn' : '')} style={{ textDecoration: 'none', color: 'inherit' }}><span>Pending orders</span><b className="num">{pending}</b><small>Waiting for you</small></Link>
        <Link to="/business/payments" className={'stat' + (unpaid.length ? ' warn' : '')} style={{ textDecoration: 'none', color: 'inherit' }}><span>Unpaid orders</span><b className="num">{unpaid.length}</b><small>{money(unpaid.reduce((a, o) => a + Number(o.total), 0))} to collect</small></Link>
        <Link to="/business/inventory" className={'stat' + (low.length ? ' warn' : '')} style={{ textDecoration: 'none', color: 'inherit' }}><span>Low-stock alerts</span><b className="num">{low.length}</b><small>{low.length ? low.slice(0, 2).map((i) => i.name).join(', ') : 'All stocked up'}</small></Link>
      </div>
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
