import { useMemo, useState } from 'react'
import * as api from '../lib/api.js'
import { useLoad } from '../lib/hooks.js'
import { Link, useRouter } from '../lib/router.jsx'
import { Avatar, Empty, ErrorNote, HeartButton, Icon, Modal, Pill, Spinner } from '../lib/ui.jsx'
import { money, UTM_LOCATIONS } from '../lib/util.js'
import { useFavourites } from './favState.jsx'
import { cartAdd, cartCount, cartSetQty, cartTotal, useCart } from './cart.js'

function VendorCard({ v, fav }) {
  return (
    <div className="vcard-wrap">
    <Link to={'/shop/' + v.id} className="vcard">
      <Avatar src={v.logo_url} name={v.name} size={56} />
      <div className="grow">
        <h3>{v.name}</h3>
        <p className="row" style={{ gap: 6, margin: '2px 0 8px' }}><Icon name="pin" size={14} />{v.location || 'UTM'}</p>
        <p style={{ marginBottom: 10 }}>{v.description}</p>
        <div className="row" style={{ gap: 6 }}>{v.is_open ? <Pill tone="green">Open</Pill> : <Pill>Closed</Pill>}<Pill tone="orange">Pickup</Pill>{v.offers_delivery && <Pill tone="orange">Delivery</Pill>}</div>
      </div>
    </Link>
    <HeartButton on={fav.isVendor(v.id)} label={v.name} onClick={() => fav.toggle('vendor', v.id)} />
    </div>
  )
}

export function HomePage() {
  const { navigate } = useRouter()
  const fav = useFavourites()
  const [q, setQ] = useState('')
  const { data, loading, error, reload } = useLoad(() => api.listVendors(), [])
  return (
    <>
      <section className="hero">
        <p className="eyebrow">Vendora / <b>UTM food, ordered ahead</b></p>
        <h1>Order from your favourite <em>UTM stalls</em>.</h1>
        <p className="lead">Browse menus, choose pickup or delivery, and skip the queue.</p>
        <form className="searchbar" onSubmit={(e) => { e.preventDefault(); navigate('/explore?q=' + encodeURIComponent(q)) }}>
          <input className="input" aria-label="Search stalls" placeholder="Search a stall or a dish, e.g. nasi lemak" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn-primary"><Icon name="search" />Search</button>
        </form>
      </section>
      <section className="section">
        <div className="row between" style={{ marginBottom: 16 }}><div><p className="eyebrow">Directory</p><h2>Stalls on Vendora</h2></div><Link to="/explore">See all</Link></div>
        {loading ? <Spinner /> : error ? <ErrorNote onRetry={reload}>{error}</ErrorNote>
          : data.length === 0 ? <Empty title="No stalls yet">Food businesses appear here as soon as they register.</Empty>
          : <div className="vgrid">{data.slice(0, 6).map((v) => <VendorCard key={v.id} v={v} fav={fav} />)}</div>}
      </section>
      <section className="section">
        <p className="eyebrow">How it works</p><h2 style={{ marginBottom: 16 }}>Three steps to lunch</h2>
        <div className="steps">
          <div className="step"><b>STEP 01</b><h3>Choose</h3><p className="muted">Find a stall and add dishes to your cart.</p></div>
          <div className="step"><b>STEP 02</b><h3>Order</h3><p className="muted">Pick pickup or delivery, set a time and place your order.</p></div>
          <div className="step"><b>STEP 03</b><h3>Enjoy</h3><p className="muted">Track it live, then collect it or wait for it at your door.</p></div>
        </div>
      </section>
    </>
  )
}

export function ExplorePage() {
  const fav = useFavourites()
  const { query } = useRouter()
  const [q, setQ] = useState(query.get('q') || '')
  const [loc, setLoc] = useState('All')
  const { data, loading, error, reload } = useLoad(() => api.listVendors(), [])
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (data || []).filter((v) => (loc === 'All' || v.location === loc) && (!t || `${v.name} ${v.description} ${v.location}`.toLowerCase().includes(t)))
  }, [data, q, loc])
  return (
    <section className="section">
      <p className="eyebrow">Directory / <b>All stalls</b></p>
      <h1 style={{ marginBottom: 24 }}>Explore <em>vendors</em></h1>
      <div className="row" style={{ marginBottom: 24 }}>
        <input className="input" style={{ maxWidth: 380 }} aria-label="Search" placeholder="Search by stall name or food" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" style={{ maxWidth: 280 }} aria-label="Location" value={loc} onChange={(e) => setLoc(e.target.value)}>
          <option>All</option>{UTM_LOCATIONS.map((l) => <option key={l}>{l}</option>)}
        </select>
      </div>
      {loading ? <Spinner /> : error ? <ErrorNote onRetry={reload}>{error}</ErrorNote>
        : list.length === 0 ? <Empty title="No stalls found">{data.length ? 'Try a different search or location.' : 'No business has registered yet.'}</Empty>
        : <div className="vgrid">{list.map((v) => <VendorCard key={v.id} v={v} fav={fav} />)}</div>}
    </section>
  )
}

export function ShopPage({ id }) {
  const { navigate } = useRouter()
  const fav = useFavourites()
  const cart = useCart()
  const [swap, setSwap] = useState(null)
  const vendor = useLoad(() => api.getVendor(id), [id])
  const menu = useLoad(() => api.listMenuPublic(id), [id], 15000)
  const v = vendor.data
  const groups = useMemo(() => {
    const g = {}
    ;(menu.data || []).forEach((m) => { (g[m.category] ||= []).push(m) })
    return Object.entries(g)
  }, [menu.data])
  const inCart = (itemId) => cart.vendorId === id ? cart.lines.find((l) => l.id === itemId)?.qty || 0 : 0

  const add = (m) => {
    if (cart.vendorId && cart.vendorId !== id && cart.lines.length) setSwap(m)
    else cartAdd(v, m)
  }
  if (vendor.loading) return <Spinner />
  if (vendor.error) return <ErrorNote onRetry={vendor.reload}>{vendor.error}</ErrorNote>
  if (!v) return <Empty title="Stall not found"><Link to="/explore">Back to all vendors</Link></Empty>

  return (
    <>
      <div className="shop-head">
        <Avatar src={v.logo_url} name={v.name} size={84} />
        <div className="grow">
          <h1>{v.name} <HeartButton on={fav.isVendor(v.id)} label={v.name} onClick={() => fav.toggle('vendor', v.id)} /></h1>
          <p className="muted row" style={{ gap: 6, marginTop: 4 }}><Icon name="pin" size={15} />{v.location || 'UTM'}</p>
          <p style={{ marginTop: 8, maxWidth: '60ch' }}>{v.description}</p>
        </div>
        <div className="row" style={{ gap: 6 }}>{v.is_open ? <Pill tone="green">Open for orders</Pill> : <Pill>Closed right now</Pill>}<Pill tone="orange">Pickup</Pill>{v.offers_delivery && <Pill tone="orange">Delivery from {money(Math.min(...(v.delivery_zones || []).map((z) => Number(z.fee)), 99) === 99 ? 0 : Math.min(...(v.delivery_zones || []).map((z) => Number(z.fee))))}</Pill>}</div>
      </div>
      {!v.is_open && <div className="note"><Icon name="clock" />This stall is not taking orders at the moment. You can still look at the menu.</div>}
      {menu.loading ? <Spinner /> : menu.error ? <ErrorNote onRetry={menu.reload}>{menu.error}</ErrorNote>
        : groups.length === 0 ? <Empty title="No menu yet">This stall has not added any food yet.</Empty>
        : groups.map(([cat, items]) => (
          <section className="menu-cat" key={cat}>
            <h2>{cat}</h2>
            {items.map((m) => {
              const can = m.orderable && v.is_open
              const n = inCart(m.id)
              return (
                <div className={'mitem' + (m.orderable ? '' : ' off')} key={m.id}>
                  {m.image_url ? <img src={m.image_url} alt="" /> : <span className="mimg"><Icon name="menu" size={26} /></span>}
                  <div className="grow">
                    <b>{m.name}</b><HeartButton on={fav.isItem(m.id)} label={m.name} onClick={() => fav.toggle('item', m.id)} />
                    {m.description && <p className="muted small">{m.description}</p>}
                    <p className="price">{money(m.price)} {!m.orderable && <Pill>Sold out</Pill>}</p>
                  </div>
                  {n > 0 ? (
                    <div className="qty"><button aria-label={'Remove one ' + m.name} onClick={() => cartSetQty(m.id, n - 1)}><Icon name="minus" size={16} /></button><b className="num">{n}</b><button aria-label={'Add one ' + m.name} onClick={() => cartAdd(v, m)}><Icon name="plus" size={16} /></button></div>
                  ) : <button className="btn btn-sm btn-primary" disabled={!can} onClick={() => add(m)}><Icon name="plus" size={16} />Add</button>}
                </div>
              )
            })}
          </section>
        ))}
      {cart.vendorId === id && cartCount(cart) > 0 && (
        <div className="floatbar"><span><b>{cartCount(cart)}</b> item{cartCount(cart) > 1 ? 's' : ''} · {money(cartTotal(cart))}</span><button className="btn btn-primary" onClick={() => navigate('/cart')}>View cart<Icon name="arrow" /></button></div>
      )}
      {swap && (
        <Modal title="Start a new cart?" onClose={() => setSwap(null)} footer={<><button className="btn" onClick={() => setSwap(null)}>Keep my cart</button><button className="btn btn-primary" onClick={() => { cartAdd(v, swap); setSwap(null) }}>Start new cart</button></>}>
          <p>You can order from one stall at a time. Your cart has items from <b>{cart.vendorName}</b>. Start a new cart with {v.name}?</p>
        </Modal>
      )}
    </>
  )
}
