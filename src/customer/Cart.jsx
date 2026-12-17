import { useMemo, useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { Link, useRouter } from '../lib/router.jsx'
import { Empty, Field, Icon, useToast } from '../lib/ui.jsx'
import { money, pickupSlots, PAY_METHODS } from '../lib/util.js'
import { cartAdd, cartClear, cartSetQty, cartTotal, useCart } from './cart.js'

export default function CartPage() {
  const cart = useCart()
  const { user, profile } = useAuth()
  const { navigate } = useRouter()
  const toast = useToast()
  const slots = useMemo(pickupSlots, [])
  const [pickup, setPickup] = useState(slots[0])
  const [method, setMethod] = useState(PAY_METHODS[0])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  if (!cart.lines.length)
    return <section className="section"><Empty title="Your cart is empty"><Link to="/explore">Find something to eat</Link></Empty></section>

  const isCustomer = user && profile?.role === 'customer'

  async function place(e) {
    e.preventDefault()
    setErr(''); setBusy(true)
    try {
      await api.placeOrder({ vendorId: cart.vendorId, items: cart.lines.map((l) => ({ menu_item_id: l.id, quantity: l.qty })), pickup, method, note })
      cartClear()
      toast('Order placed. The stall will confirm it shortly.')
      navigate('/orders')
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }

  return (
    <section className="section">
      <h1 style={{ marginBottom: 24 }}>Your cart</h1>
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
          <div className="row between" style={{ marginTop: 16 }}><b>Total</b><b className="price" style={{ fontSize: 20 }}>{money(cartTotal(cart))}</b></div>
        </div>

        <form className="card form" onSubmit={place}>
          <h3>Pickup and payment</h3>
          {!isCustomer && <div className="note"><Icon name="user" />Log in with a student account to place this order. <Link to="/login?next=/cart" className="btn btn-sm">Log in</Link></div>}
          <Field label="Pickup time"><select className="input" value={pickup} onChange={(e) => setPickup(e.target.value)}>{slots.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="How will you pay?">
            <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select>
          </Field>
          <p className="field-h">{method === 'Cash on pickup' ? 'Pay in cash when you collect. The stall marks it paid.' : 'The stall confirms your order first. Then pay and tap "I have paid" on My Orders. The stall marks it paid once the money arrives.'}</p>
          <Field label="Note for the stall (optional)"><textarea className="input" maxLength={300} placeholder="Less spicy, no egg…" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          {err && <div className="note note-err" role="alert"><Icon name="alert" />{err}</div>}
          <button className="btn btn-primary btn-block" disabled={busy || !isCustomer}>{busy ? 'Placing order…' : `Place order · ${money(cartTotal(cart))}`}</button>
        </form>
      </div>
    </section>
  )
}
