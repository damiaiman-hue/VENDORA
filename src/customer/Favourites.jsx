import * as api from '../lib/api.js'
import { useLoad } from '../lib/hooks.js'
import { useAuth } from '../lib/auth.jsx'
import { Link } from '../lib/router.jsx'
import { Avatar, Empty, ErrorNote, HeartButton, Icon, Pill, Spinner } from '../lib/ui.jsx'
import { money, orderNo } from '../lib/util.js'
import { cartAdd } from './cart.js'
import { ReorderButton, useFavourites } from './favState.jsx'
import { useToast } from '../lib/ui.jsx'

export default function FavouritesPage() {
  const { user, profile, loading } = useAuth()
  const toast = useToast()
  const f = useFavourites()
  const ok = Boolean(user && profile?.role === 'customer')
  const vendors = useLoad(() => (ok ? api.listVendors() : Promise.resolve([])), [ok])
  const dishes = useLoad(() => (ok ? api.listFavouriteDishes() : Promise.resolve([])), [ok, f.fav.items.length])
  const orders = useLoad(() => (ok ? api.listMyOrders() : Promise.resolve([])), [ok])
  if (loading) return <Spinner />
  if (!ok) return <section className="section"><Empty title="Log in to see your favourites"><Link to="/login?next=/favourites" className="btn btn-primary">Log in</Link></Empty></section>
  if (vendors.error || orders.error) return <ErrorNote onRetry={() => { vendors.reload(); orders.reload() }}>{vendors.error || orders.error}</ErrorNote>
  if (vendors.loading || orders.loading) return <Spinner />

  const byId = Object.fromEntries((vendors.data || []).map((v) => [v.id, v]))
  const favStalls = f.fav.vendors.map((id) => byId[id]).filter(Boolean)
  const recent = (orders.data || []).filter((o) => o.status !== 'Cancelled').slice(0, 3)
  return (
    <section className="section stack" style={{ gap: 32 }}>
      <div><p className="eyebrow">Saved / <b>Favourites</b></p><h1>Your <em>favourites</em></h1><p className="muted" style={{ marginTop: 6 }}>Stalls and dishes you saved with the heart, and your latest orders to repeat.</p></div>

      <div>
        <h2 style={{ marginBottom: 12 }}>Order again</h2>
        {recent.length === 0 ? <p className="muted">Your recent orders will appear here.</p> : (
          <div className="card card-flush list">
            {recent.map((o) => (
              <div className="lrow" key={o.id} style={{ cursor: 'default' }}>
                <div className="who"><Avatar src={null} name={o.vendors?.name} size={40} /><span><b>{o.vendors?.name}</b><span className="muted small">{orderNo(o)}</span></span></div>
                <span className="items">{o.order_items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</span>
                <b className="amt">{money(o.total)}</b>
                <span className="pills"><ReorderButton order={o} /></span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 style={{ marginBottom: 12 }}>Favourite stalls</h2>
        {favStalls.length === 0 ? <div className="card"><Empty title="No favourite stalls yet">Tap the heart on a stall to keep it here. <Link to="/explore">Explore vendors</Link></Empty></div> : (
          <div className="vgrid">
            {favStalls.map((v) => (
              <div className="vcard-wrap" key={v.id}>
                <Link to={'/shop/' + v.id} className="vcard">
                  <Avatar src={v.logo_url} name={v.name} size={56} />
                  <div className="grow"><h3>{v.name}</h3><p className="row" style={{ gap: 6, margin: '2px 0 8px' }}><Icon name="pin" size={14} />{v.location || 'UTM'}</p>
                    <div className="row" style={{ gap: 6 }}>{v.is_open ? <Pill tone="green">Open</Pill> : <Pill>Closed</Pill>}</div></div>
                </Link>
                <HeartButton on label={v.name} onClick={() => f.toggle('vendor', v.id)} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 style={{ marginBottom: 12 }}>Favourite dishes</h2>
        {dishes.loading ? <Spinner /> : (dishes.data || []).length === 0 ? <div className="card"><Empty title="No favourite dishes yet">Open a stall's menu and tap the heart next to a dish.</Empty></div> : (
          <div className="card card-flush list">
            {dishes.data.map((m) => {
              const v = byId[m.vendor_id]
              return (
                <div className="lrow" key={m.id} style={{ cursor: 'default' }}>
                  <div className="who"><span><b>{m.name}</b><span className="muted small">{v?.name || 'Stall'}</span></span></div>
                  <span className="items">{m.description}</span>
                  <b className="amt">{money(m.price)}</b>
                  <span className="pills">
                    <HeartButton on label={m.name} onClick={() => f.toggle('item', m.id)} />
                    {m.orderable && v?.is_open ? <button className="btn btn-sm btn-primary" onClick={() => { cartAdd(v, m); toast(m.name + ' added to your cart') }}><Icon name="plus" size={16} />Add</button> : <Pill>{m.orderable ? 'Closed' : 'Sold out'}</Pill>}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
