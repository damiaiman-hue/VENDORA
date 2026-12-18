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
