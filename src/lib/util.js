export const money = (n) =>
  'RM ' + Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const qty = (n) => String(+(+n).toFixed(2))

export const STATUSES = ['Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Completed', 'Cancelled']
export const NEXT_STATUS = {
  Pending: ['Confirmed', 'Confirm order'],
  Confirmed: ['Preparing', 'Start preparing'],
  Preparing: ['Ready for Pickup', 'Mark ready'],
  'Ready for Pickup': ['Completed', 'Complete order'],
}
export const PAY_METHODS = ['DuitNow QR', 'Online Banking (FPX)', "Touch 'n Go eWallet", 'Cash on pickup']
export const UTM_LOCATIONS = [
  'Kolej Tun Razak (KTR)', 'Kolej Tun Dr Ismail (KTDI)', 'Kolej Tun Fatimah (KTF)', 'Kolej Perdana',
  'Kolej Rahman Putra (KRP)', 'Kolej Datin Seri Endon (KDSE)', 'Kolej 9 & 10', 'Fakulti Komputing',
  'Fakulti Kejuruteraan Elektrik', 'Fakulti Kejuruteraan Mekanikal', 'Perpustakaan Sultanah Zanariah',
  'Dewan Sultan Iskandar', 'Other (inside UTM)',
]

export const orderNo = (o) => 'VD-' + String(o.order_no).padStart(4, '0')
export const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })
export const dayOf = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
export const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString()
export const initials = (name = '') =>
  name.split(/\s+/).filter((w) => w && !/^(bin|binti|a\/l|a\/p)$/i.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'
export const digits = (p = '') => p.replace(/\D/g, '')
export const phoneShow = (p = '') => {
  const d = digits(p)
  return d.length >= 9 ? `${d.slice(0, 3)}-${d.slice(3, 6)} ${d.slice(6)}` : p
}
export const waLink = (phone, text) => {
  let d = digits(phone)
  if (d.startsWith('0')) d = '6' + d
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`
}

// Pickup slots every 15 minutes, starting 20 minutes from now, until 9 PM today.
export function pickupSlots() {
  const out = []
  const now = new Date()
  const t = new Date(now.getTime() + 20 * 60000)
  t.setMinutes(Math.ceil(t.getMinutes() / 15) * 15, 0, 0)
  while (t.getHours() < 21 && out.length < 24) {
    out.push('Today, ' + t.toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' }))
    t.setMinutes(t.getMinutes() + 15)
  }
  if (!out.length) for (const h of ['8:00 AM', '9:00 AM', '10:00 AM', '12:00 PM']) out.push('Tomorrow, ' + h)
  return out
}

export const stockState = (i) => (Number(i.quantity) <= 0 ? 'out' : Number(i.quantity) <= Number(i.reorder_level) ? 'low' : 'ok')

// Vendor-side view of whether a menu item can be sold, using their own inventory.
export function menuStatus(item, inventory) {
  if (!item.available) return { ok: false, why: 'Hidden by you' }
  let left = Infinity
  for (const r of item.recipe || []) {
    const inv = inventory.find((i) => i.id === r.inventory_item_id)
    if (!inv) continue
    if (!inv.available) return { ok: false, why: `${inv.name} marked unavailable` }
    if (Number(inv.quantity) < Number(r.quantity)) return { ok: false, why: `Out of ${inv.name}` }
    left = Math.min(left, Math.floor(Number(inv.quantity) / Number(r.quantity)))
  }
  return { ok: true, left: left === Infinity ? null : left }
}

// A method counts as set up when the vendor added a QR or any account detail. Cash needs nothing.
export const payConfigured = (vendor, method) => {
  if (method === 'Cash on pickup') return true
  const p = vendor?.payment_options?.[method]
  return Boolean(p && (p.qr_url || p.account_no))
}
// Kolej (residential colleges) a stall can deliver to. Each stall sets its own fee and travel time per kolej.
export const KOLEJ = [
  'Kolej Tun Dr Ismail (KTDI)', 'Kolej Tun Hussein Onn (KTHO)', 'Kolej Tun Razak (KTR)', 'Kolej Tun Fatimah (KTF)', 'Kolej Perdana (KP)',
  'Kolej Rahman Putra (KRP)', 'Kolej Datin Seri Endon (KDSE)', "Kolej Dato' Onn Jaafar (KDOJ)", 'Kolej Tuanku Canselor (KTC)', 'Kolej 9 & 10',
]
export const zoneShort = (n = '') => (n.match(/\(([^)]+)\)/) || [, n])[1]
export const etaText = (o) => (o.eta_max ? `${o.eta_min}–${o.eta_max} min` : 'Soon')
// Estimate text shown to students, like a delivery app: it counts down from when the order was placed.
export function etaInfo(o, now = Date.now()) {
  const dlv = o.fulfilment === 'delivery'
  if (o.status === 'Cancelled') return null
  if (o.status === 'Completed') return { title: dlv ? 'Delivered' : 'Collected', sub: 'Enjoy your meal!', done: true }
  if (o.status === 'Ready for Pickup')
    return dlv ? { title: 'Driver is on the way', sub: `Arriving in about ${Math.max(2, o.travel_minutes || 10)} min` } : { title: 'Ready for pickup', sub: 'Come and collect it at the stall', done: true }
  if (o.scheduled_for && !dlv) return { title: o.status === 'Pending' ? 'Waiting for the stall to accept' : 'Your order is booked', sub: 'Pickup at ' + fmtWhen(o.scheduled_for), scheduled: true }
  const el = (now - new Date(o.created_at).getTime()) / 60000
  const title = o.status === 'Pending' ? 'Waiting for the stall to accept' : 'Preparing your food'
  if (el >= o.eta_max) return { title, sub: 'Any minute now' }
  const lo = Math.max(0, Math.round(o.eta_min - el))
  const hi = Math.max(lo + 5, Math.round(o.eta_max - el))
  return { title, sub: `${dlv ? 'Arriving' : 'Ready'} in ${lo}–${hi} min` }
}
export const fmtClock = (iso) => new Date(iso).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })
export const fmtWhen = (iso) => {
  const d = new Date(iso), t = new Date()
  const day = d.toDateString() === t.toDateString() ? 'Today' : d.toDateString() === new Date(t.getTime() + 864e5).toDateString() ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  return day + ', ' + fmtClock(iso)
}
// Later-pickup choices, every 15 minutes, starting after the stall's preparing time (until 9 PM, or tomorrow morning).
export function pickupChoices(prepMinutes = 20) {
  const out = []
  const t = new Date(Date.now() + (prepMinutes + 5) * 60000)
  t.setMinutes(Math.ceil(t.getMinutes() / 15) * 15, 0, 0)
  while (out.length < 20 && t.getHours() >= 7 && t.getHours() < 21 && t.toDateString() === new Date().toDateString()) { out.push({ iso: t.toISOString(), label: 'Today, ' + fmtClock(t) }); t.setMinutes(t.getMinutes() + 15) }
  if (out.length < 4) { const m = new Date(); m.setDate(m.getDate() + 1); m.setHours(8, 0, 0, 0); for (let i = 0; i < 9; i++) { out.push({ iso: m.toISOString(), label: 'Tomorrow, ' + fmtClock(m) }); m.setMinutes(m.getMinutes() + 30) } }
  return out
}
// Sales totals and best sellers, not counting cancelled orders. "Month" means since the 1st of this calendar month.
export function salesSummary(orders, now = new Date()) {
  const live = orders.filter((o) => o.status !== 'Cancelled')
  const startDay = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startWeek = new Date(startDay.getTime() - 6 * 864e5)
  const startMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const sum = (from) => { const l = live.filter((o) => new Date(o.created_at) >= from); return { total: l.reduce((a, o) => a + Number(o.total), 0), count: l.length } }
  const counts = {}
  live.filter((o) => new Date(o.created_at) >= startMonth).forEach((o) => o.order_items.forEach((i) => { const c = (counts[i.name] ||= { qty: 0, revenue: 0 }); c.qty += i.quantity; c.revenue += i.quantity * Number(i.price) }))
  const best = Object.entries(counts).map(([name, c]) => ({ name, ...c })).sort((a, b) => b.qty - a.qty)
  return { today: sum(startDay), week: sum(startWeek), month: sum(startMonth), best, monthName: now.toLocaleDateString('en-GB', { month: 'long' }) }
}
export const isDelivery = (o) => o.fulfilment === 'delivery'
// Delivery orders reuse the same stages with friendlier words.
export function statusLabel(status, delivery) {
  if (!delivery) return status
  return status === 'Ready for Pickup' ? 'Out for delivery' : status === 'Completed' ? 'Delivered' : status
}
export function nextLabel(order) {
  const n = NEXT_STATUS[order.status]
  if (!n) return null
  if (isDelivery(order)) {
    if (order.status === 'Preparing') return [n[0], 'Out for delivery']
    if (order.status === 'Ready for Pickup') return [n[0], 'Mark delivered']
  }
  return n
}

/* ---------- payment status ---------- */
// What the vendor and the student see. Cancelled and refunded orders are not part of the four live states.
export const PAY_LABEL = { awaiting: 'Awaiting payment', submitted: 'Receipt submitted', verified: 'Verified', rejected: 'Rejected', refunded: 'Refunded', cancelled: 'No payment due' }
export function payState(o) {
  if (o.status === 'Cancelled') return o.payment_status === 'paid' ? 'refund_due' : o.payment_status === 'refunded' ? 'refunded' : 'cancelled'
  if (o.payment_status === 'paid') return 'verified'
  if (o.payment_status === 'refunded') return 'refunded'
  if (o.payment_status === 'rejected') return 'rejected'
  return o.payment_claimed ? 'submitted' : 'awaiting'
}
// Money still to be received on a live order (not yet verified).
export const owes = (o) => o.status !== 'Cancelled' && (o.payment_status === 'unpaid' || o.payment_status === 'rejected')

/* ---------- finance ---------- */
// Sales and profit use orders the vendor has accepted (Confirmed or later, not cancelled), because that is
// when ingredients are deducted. Ingredient cost = recipe quantity x cost per unit set in Inventory.
export function financeSummary(orders, menu, inventory, from = null) {
  const cost = {}; inventory.forEach((i) => { cost[i.id] = i.unit_cost })
  const recipe = {}; menu.forEach((m) => { recipe[m.id] = m.recipe || [] })
  const list = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Pending' && (!from || new Date(o.created_at) >= from))
  const missing = new Set()
  let sales = 0, received = 0, expenses = 0
  const st = { awaiting: 0, submitted: 0, rejected: 0, verified: 0 }
  list.forEach((o) => {
    sales += Number(o.total)
    if (o.payment_status === 'paid') received += Number(o.total)
    const k = payState(o); if (k in st) st[k]++
    ;(o.order_items || []).forEach((it) => (recipe[it.menu_item_id] || []).forEach((r) => {
      const c = cost[r.inventory_item_id]
      if (c == null) { missing.add(r.inventory_item_id); return }
      expenses += Number(r.quantity) * it.quantity * Number(c)
    }))
  })
  const names = [...missing].map((id) => inventory.find((i) => i.id === id)?.name).filter(Boolean)
  return { count: list.length, sales, received, outstanding: sales - received, expenses, profit: sales - expenses, margin: sales ? (sales - expenses) / sales : 0, missingCost: names, states: st }
}
