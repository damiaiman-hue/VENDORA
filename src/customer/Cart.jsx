import { useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Link, useRouter } from '../lib/router.jsx'
import { useLoad } from '../lib/hooks.js'
import { Empty, Field, Icon, useToast } from '../lib/ui.jsx'
import PayInfo from '../lib/PayInfo.jsx'
import { money, payConfigured, PAY_METHODS, zoneShort } from '../lib/util.js'
import { cartAdd, cartClear, cartSetQty, cartTotal, useCart } from './cart.js'

export default function CartPage() {
  const cart = useCart()
  const { user, profile } = useAuth()
  const { navigate } = useRouter()
  const toast = useToast()
  const [method, setMethod] = useState(PAY_METHODS[0])
  const [note, setNote] = useState('')
  const [mode, setMode] = useState('pickup')
  const [address, setAddress] = useState('')
  const [zoneName, setZoneName] = useState('')
  const vendor = useLoad(() => (cart.vendorId ? api.getVendor(cart.vendorId) : Promise.resolve(null)), [cart.vendorId])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  if (!cart.lines.length)
    return <section className="section"><Empty title="Your cart is empty"><Link to="/explore">Find something to eat</Link></Empty></section>

  const isCustomer = user && profile?.role === 'customer'
  const zones = vendor.data?.delivery_zones || []
  const canDeliver = Boolean(vendor.data?.offers_delivery) && zones.length > 0
  const delivery = mode === 'delivery' && canDeliver
  const zone = delivery ? zones.find((z) => z.name === zoneName) || zones[0] : null
  const fee = zone ? Number(zone.fee) || 0 : 0
  const prep = Number(vendor.data?.prep_minutes) || 20
  const travel = zone ? Number(zone.minutes) || 0 : 0
  const grand = cartTotal(cart) + fee
  const methods = PAY_METHODS.filter((m) => payConfigured(vendor.data, m))
  const chosen = methods.includes(method) ? method : methods[0]

  async function place(e) {
    e.preventDefault()
    setErr(''); setBusy(true)
    try {
      await api.placeOrder({ vendorId: cart.vendorId, items: cart.lines.map((l) => ({ menu_item_id: l.id, quantity: l.qty })), method: chosen, note, fulfilment: delivery ? 'delivery' : 'pickup', address, zone: zone?.name })
      cartClear()
      toast('Order placed. The stall will confirm it shortly.')
      navigate('/orders')
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }

  return (
    <section className="section">
      <p className="eyebrow">Cart / <b>{cart.vendorName}</b></p>
      <h1 style={{ marginBottom: 28 }}>Your <em>cart</em></h1>
      <div className="cart-grid">
        <div className="card">
          <h3 style={{ marginBottom: 4 }}>{cart.vendorName}</h3>
          {cart.lines.map((l) => (
            <div className="mitem" key={l.id}>
              <div className="grow"><b>{l.name}</b><p className="price muted">{money(l.price)}</p></div>
              <div className="qty">
                <button aria-label={'Remove one ' + l.name} onClick={() => cartSetQty(l.id, l.qty - 1)}><Icon name="minus" size={16} /></button>
                <b className="num">{l.qty}</b>
                <button aria-label={'Add one ' + l.name} onClick={() => cartAdd({ id: cart.vendorId, name: cart.vendorName }, l)}><Icon name="plus" size={16} /></button>
              </div>
              <b className="price" style={{ minWidth: 80, textAlign: 'right' }}>{money(l.price * l.qty)}</b>
            </div>
          ))}
          <div className="irow" style={{ marginTop: 8 }}><span className="muted">Subtotal</span><span className="num">{money(cartTotal(cart))}</span></div>
          {delivery && <div className="irow"><span className="muted">Delivery fee</span><span className="num">{fee > 0 ? money(fee) : 'Free'}</span></div>}
          <div className="irow total"><span>Total</span><span className="price" style={{ fontSize: 20 }}>{money(grand)}</span></div>
        </div>

        <form className="card form" onSubmit={place}>
          <p className="eyebrow" style={{ margin: 0 }}>Checkout</p>
          <h3>{delivery ? 'Delivery and payment' : 'Pickup and payment'}</h3>
          {canDeliver && <div className="seg" role="group" aria-label="Pickup or delivery" style={{ alignSelf: 'flex-start' }}><button type="button" aria-pressed={mode === 'pickup'} onClick={() => setMode('pickup')}>Pickup</button><button type="button" aria-pressed={mode === 'delivery'} onClick={() => setMode('delivery')}>Delivery</button></div>}
          {!isCustomer && <div className="note"><Icon name="user" />Log in with a student account to place this order. <Link to="/login?next=/cart" className="btn btn-sm">Log in</Link></div>}
          {delivery && <Field label="Which kolej?"><select className="input" value={zone.name} onChange={(e) => setZoneName(e.target.value)}>{zones.map((z) => <option key={z.name} value={z.name}>{z.name} · {Number(z.fee) > 0 ? money(z.fee) : 'Free'}</option>)}</select></Field>}
          {delivery && <Field label="Block and room" hint="So the rider can find you."><input className="input" required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g. Block B, Room 214" /></Field>}
          <div className="eta"><Icon name="clock" size={22} /><div><b>{delivery ? 'Estimated delivery' : 'Ready for pickup in'} {prep + travel}–{prep + travel + 10} min</b><span>{delivery ? `About ${prep} min to prepare, then ${travel} min to ${zoneShort(zone.name)}.` : `The stall needs about ${prep} min to prepare your food.`}</span></div></div>
          <Field label="How will you pay?">
            <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m}>{m}</option>)}</select>
          </Field>
          <PayInfo vendor={vendor.data} method={chosen} delivery={delivery} />
          <Field label="Note for the stall (optional)"><textarea className="input" maxLength={300} placeholder="Less spicy, no egg…" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          {err && <div className="note note-err" role="alert"><Icon name="alert" />{err}</div>}
          <button className="btn btn-primary btn-block" disabled={busy || !isCustomer}>{busy ? 'Placing order…' : `Place order · ${money(grand)}`}</button>
        </form>
      </div>
    </section>
  )
}
