import { useMemo, useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Link, useRouter } from '../lib/router.jsx'
import { useLoad } from '../lib/hooks.js'
import { Empty, Field, Icon, useToast } from '../lib/ui.jsx'
import PayInfo from '../lib/PayInfo.jsx'
import { pickupChoices, money, payConfigured, PAY_METHODS, zoneShort } from '../lib/util.js'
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
  const [when, setWhen] = useState('asap')
  const [slot, setSlot] = useState('')
  const [tried, setTried] = useState(false)
  const prep0 = Number(vendor.data?.prep_minutes) || 20
  const choices = useMemo(() => pickupChoices(prep0), [prep0])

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
  const later = !delivery && when === 'later'
  const slotIso = slot && choices.some((c) => c.iso === slot) ? slot : choices[0]?.iso
  const addressErr = delivery && address.trim().length < 3 ? 'Enter your block and room so the rider can find you.' : ''
  const methodErr = !chosen ? 'This stall has not set up a payment method yet.' : ''

  async function place(e) {
    e.preventDefault()
    setErr(''); setTried(true)
    if (addressErr || methodErr) return
    setBusy(true)
    try {
      const newId = await api.placeOrder({ vendorId: cart.vendorId, items: cart.lines.map((l) => ({ menu_item_id: l.id, quantity: l.qty })), method: chosen, note, fulfilment: delivery ? 'delivery' : 'pickup', address, zone: zone?.name, schedule: later ? slotIso : null })
      cartClear()
      const online = chosen !== 'Cash on pickup'
      toast(online ? 'Order placed. Pay now to confirm it with the stall.' : 'Order placed. Your collection number is on My Orders.')
      navigate(online && newId ? '/orders?pay=' + newId : '/orders')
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

        <form className="card form" onSubmit={place} noValidate>
          <p className="eyebrow" style={{ margin: 0 }}>Checkout</p>
          <h3>{delivery ? 'Delivery and payment' : 'Pickup and payment'}</h3>
          {canDeliver && <div className="seg" role="group" aria-label="Pickup or delivery" style={{ alignSelf: 'flex-start' }}><button type="button" aria-pressed={mode === 'pickup'} onClick={() => setMode('pickup')}>Pickup</button><button type="button" aria-pressed={mode === 'delivery'} onClick={() => setMode('delivery')}>Delivery</button></div>}
          {!isCustomer && <div className="note"><Icon name="user" />Log in with a student account to place this order. <Link to="/login?next=/cart" className="btn btn-sm">Log in</Link></div>}
          {delivery && <Field label="Which kolej?"><select className="input" value={zone.name} onChange={(e) => setZoneName(e.target.value)}>{zones.map((z) => <option key={z.name} value={z.name}>{z.name} · {Number(z.fee) > 0 ? money(z.fee) : 'Free'}</option>)}</select></Field>}
          {delivery && <Field label="Block and room" hint="So the rider can find you." error={tried ? addressErr : ''}><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g. Block B, Room 214" /></Field>}
          {!delivery && (
            <div className="field">
              <span className="field-l">When do you want it?</span>
              <div className="seg" role="group" aria-label="Pickup timing" style={{ alignSelf: 'flex-start' }}><button type="button" aria-pressed={when === 'asap'} onClick={() => setWhen('asap')}>As soon as possible</button><button type="button" aria-pressed={when === 'later'} onClick={() => setWhen('later')}>Pick a time</button></div>
              {later && <select className="input" aria-label="Pickup time" value={slotIso} onChange={(e) => setSlot(e.target.value)}>{choices.map((c) => <option key={c.iso} value={c.iso}>{c.label}</option>)}</select>}
            </div>
          )}
          <div className="eta"><Icon name="clock" size={22} /><div><b>{later ? 'Pickup at ' + choices.find((c) => c.iso === slotIso)?.label : (delivery ? 'Estimated delivery' : 'Ready for pickup in')}{later ? '' : ' '} {prep + travel}–{prep + travel + 10} min</b><span>{delivery ? `About ${prep} min to prepare, then ${travel} min to ${zoneShort(zone.name)}.` : later ? `The stall will have it ready for you then. It needs about ${prep} min to prepare.` : `The stall needs about ${prep} min to prepare your food.`}</span></div></div>
          <Field label="How will you pay?">
            <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map((m) => <option key={m}>{m}</option>)}</select>
          </Field>
          {methodErr ? <div className="note note-err" role="alert"><Icon name="alert" />{methodErr}</div> : <PayInfo vendor={vendor.data} method={chosen} delivery={delivery} />}
          <Field label="Note for the stall (optional)"><textarea className="input" maxLength={300} placeholder="Less spicy, no egg…" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          {err && <div className="note note-err" role="alert"><Icon name="alert" />{err}</div>}
          <button className="btn btn-primary btn-block" disabled={busy || !isCustomer}>{busy ? 'Placing order…' : `Place order · ${money(grand)}`}</button>
        </form>
      </div>
    </section>
  )
}
