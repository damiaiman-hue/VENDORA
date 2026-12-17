// The cart is a temporary, per-browser basket (one business at a time). Orders themselves are saved in the database.
import { useSyncExternalStore } from 'react'

const KEY = 'stallsync.cart'
let cart = { vendorId: null, vendorName: '', lines: [] }
try { cart = JSON.parse(localStorage.getItem(KEY)) || cart } catch { /* no storage */ }
const subs = new Set()
const set = (next) => {
  cart = next
  try { localStorage.setItem(KEY, JSON.stringify(cart)) } catch { /* ignore */ }
  subs.forEach((f) => f())
}

export const useCart = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => cart)
export const cartCount = (c) => c.lines.reduce((a, l) => a + l.qty, 0)
export const cartTotal = (c) => c.lines.reduce((a, l) => a + l.qty * l.price, 0)

export function cartAdd(vendor, item) {
  const base = cart.vendorId === vendor.id ? cart : { vendorId: vendor.id, vendorName: vendor.name, lines: [] }
  const lines = [...base.lines]
  const i = lines.findIndex((l) => l.id === item.id)
  if (i >= 0) lines[i] = { ...lines[i], qty: Math.min(20, lines[i].qty + 1) }
  else lines.push({ id: item.id, name: item.name, price: Number(item.price), qty: 1 })
  set({ ...base, lines })
}
export function cartSetQty(id, qty) {
  const lines = cart.lines.map((l) => (l.id === id ? { ...l, qty } : l)).filter((l) => l.qty > 0)
  set(lines.length ? { ...cart, lines } : { vendorId: null, vendorName: '', lines: [] })
}
export const cartClear = () => set({ vendorId: null, vendorName: '', lines: [] })
