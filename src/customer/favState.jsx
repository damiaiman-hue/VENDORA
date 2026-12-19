import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api.js'
import { useAuth } from '../lib/auth.jsx'
import { useRouter } from '../lib/router.jsx'
import { ConfirmDialog, Icon, useToast } from '../lib/ui.jsx'
import { cartAdd, cartClear, cartCount, useCart } from './cart.js'

// Which stalls and dishes this student has saved. Guests are sent to log in when they tap a heart.
export function useFavourites() {
  const { user, profile } = useAuth()
  const { navigate } = useRouter()
  const toast = useToast()
  const ok = Boolean(user && profile?.role === 'customer')
  const [fav, setFav] = useState({ vendors: [], items: [] })
  useEffect(() => {
    if (!ok) { setFav({ vendors: [], items: [] }); return }
    api.listFavourites().then(setFav).catch(() => {})
  }, [ok])
  const toggle = useCallback(async (kind, id) => {
    if (!ok) { toast('Log in with a student account to save favourites'); navigate('/login?next=' + encodeURIComponent(location.hash.replace(/^#/, ''))); return }
    const key = kind === 'vendor' ? 'vendors' : 'items'
    const on = !fav[key].includes(id)
    setFav((f) => ({ ...f, [key]: on ? [...f[key], id] : f[key].filter((x) => x !== id) }))
    try { await (kind === 'vendor' ? api.setFavouriteVendor(id, on) : api.setFavouriteItem(id, on)); toast(on ? 'Saved to favourites' : 'Removed from favourites') }
    catch (e) { setFav(fav); toast(e.message, 'err') }
  }, [ok, fav, navigate, toast])
  return { fav, toggle, isVendor: (id) => fav.vendors.includes(id), isItem: (id) => fav.items.includes(id) }
}

// "Order again": copies the dishes of a past order into the cart, skipping anything no longer available.
export function ReorderButton({ order, small = true, label = 'Order again' }) {
  const { navigate } = useRouter()
  const toast = useToast()
  const cart = useCart()
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true)
    try {
      const [vendor, menu] = await Promise.all([api.getVendor(order.vendor_id), api.listMenuPublic(order.vendor_id)])
      if (!vendor) throw new Error('This stall is no longer on Vendora.')
      if (!vendor.is_open) throw new Error(`${vendor.name} is closed right now. Try again when they are open.`)
      const skipped = []
      cartClear()
      order.order_items.forEach((it) => {
        const m = menu.find((x) => x.id === it.menu_item_id)
        if (!m || !m.orderable || m.available === false) { skipped.push(it.name); return }
        for (let i = 0; i < Math.min(20, it.quantity); i++) cartAdd(vendor, m)
      })
      if (skipped.length === order.order_items.length) throw new Error('None of these dishes are available right now.')
      toast(skipped.length ? `Added to your cart. Not available now: ${skipped.join(', ')}.` : 'Added to your cart. Check it over, then place your order.')
      setAsk(false); navigate('/cart')
    } catch (e) { toast(e.message, 'err'); setAsk(false) } finally { setBusy(false) }
  }
  return (
    <>
      <button className={'btn' + (small ? ' btn-sm' : '')} disabled={busy} onClick={() => (cartCount(cart) > 0 ? setAsk(true) : run())}><Icon name="redo" size={16} />{label}</button>
      {ask && <ConfirmDialog title="Replace your cart?" confirmLabel="Replace and continue" busy={busy} onCancel={() => setAsk(false)} onConfirm={run}>
        <p>Your cart already has items from <b>{cart.vendorName}</b>. Ordering again will replace them.</p>
      </ConfirmDialog>}
    </>
  )
}
