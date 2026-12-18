// PREVIEW ONLY. Same functions as src/lib/api.js, but the "database" is this browser's localStorage.
// It lets you click through the whole student + vendor flow without a Supabase project.
// Passwords are salted and hashed, accounts persist across log out / log in, and every vendor
// can only see their own business data. It mirrors the rules in supabase/schema.sql.
export const mode = 'local'
export const isConfigured = true
export const demoAccounts = {
  vendor: [
    { label: 'Warung Kak Ros', email: 'demo@warungkakros.my', password: 'demo1234' },
    { label: 'Dapur Pak Din', email: 'demo@dapurpakdin.my', password: 'demo1234' },
  ],
  customer: [{ label: 'Demo student', email: 'student@demo.my', password: 'demo1234' }],
}

const ZONES = [
  { name: 'Kolej Tun Dr Ismail (KTDI)', fee: 1, minutes: 5 },
  { name: 'Kolej Tun Hussein Onn (KTHO)', fee: 1, minutes: 6 },
  { name: 'Kolej Tun Razak (KTR)', fee: 2, minutes: 10 },
  { name: 'Kolej Perdana (KP)', fee: 3, minutes: 15 },
]
// Placeholder QR drawn as an image so the demo shows the flow. Real vendors upload their own.
function sampleQr(name) {
  let cells = ''
  let s = 7
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13)
    s = (s * 9301 + 49297) % 233280
    if (!finder && s / 233280 > 0.5) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`
  }
  const f = (x, y) => `<path d="M${x} ${y}h7v7h-7z" fill="none" stroke="#000" stroke-width="1" transform="translate(.5 .5) scale(.857)"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 25 25"><rect x="-2" y="-2" width="25" height="25" fill="#fff"/><g fill="#000">${cells}${f(0, 0)}${f(14, 0)}${f(0, 14)}</g></svg>`
  const qr = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
  return {
    'DuitNow QR': { qr_url: qr, account_name: name, bank: 'Maybank', account_no: '5123 4567 8901' },
    "Touch 'n Go eWallet": { qr_url: qr, account_name: name, account_no: '012 555 0111' },
    'Online Banking (FPX)': { bank: 'Maybank', account_name: name, account_no: '5123 4567 8901' },
  }
}
const KEY = 'vendora.preview.v5'
const SKEY = 'vendora.preview.session'
let db = null
let session = null
const listeners = new Set()
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36))
const clone = (x) => JSON.parse(JSON.stringify(x))
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* memory only */ } }
const emit = () => listeners.forEach((f) => f())
const setSession = (id) => { session = id; try { id ? localStorage.setItem(SKEY, id) : localStorage.removeItem(SKEY) } catch { /* ignore */ } emit() }

async function sha(text) {
  if (crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  let h = 5381
  for (const c of text) h = ((h << 5) + h + c.charCodeAt(0)) | 0
  return String(h)
}
const hashPw = async (pw, salt) => sha(salt + ':' + pw)
const readFile = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Could not read the image')); r.readAsDataURL(file) })

/* ---------- seed (optional demo data) ---------- */
const VENDOR_SPECS = [
  {
    email: 'demo@warungkakros.my', owner: 'Rosnah Ahmad', phone: '0125550111', delivery: true, fee: 2,
    name: 'Warung Kak Ros', location: 'Kolej Tun Dr Ismail (KTDI)', description: 'Nasi lemak, mi goreng and kuih, cooked fresh every morning.',
    inv: [['rice', 'Beras (rice)', 'ingredient', 'kg', 11.5, 5], ['chicken', 'Ayam (chicken pieces)', 'ingredient', 'pcs', 26, 15], ['egg', 'Telur (eggs)', 'ingredient', 'pcs', 44, 20], ['sambal', 'Sambal tumis', 'ingredient', 'kg', 3.2, 1.5],
      ['santan', 'Santan (coconut milk)', 'ingredient', 'L', 6, 3], ['bilis', 'Ikan bilis', 'ingredient', 'kg', 0.4, 0.5], ['sotong', 'Sotong (squid)', 'ingredient', 'kg', 0, 1], ['mee', 'Mi kuning (noodles)', 'ingredient', 'kg', 4, 3],
      ['tea', 'Teh tarik premix', 'ingredient', 'sachet', 46, 30], ['sirap', 'Sirap bandung', 'ingredient', 'L', 0.9, 1], ['puff', 'Karipap daging', 'ready', 'pcs', 12, 20], ['water', 'Mineral water 500ml', 'ready', 'btl', 24, 12]],
    menu: [['Nasi Lemak Biasa', 'Rice', 5, 'Coconut rice, sambal, ikan bilis, egg and cucumber.', { rice: .18, sambal: .04, santan: .05, bilis: .01, egg: 1 }],
      ['Nasi Lemak Ayam Goreng', 'Rice', 9.5, 'Our bestseller. Crispy fried chicken on coconut rice.', { rice: .18, chicken: 1, sambal: .04, santan: .05, bilis: .01, egg: 1 }],
      ['Nasi Lemak Sotong', 'Rice', 10.5, 'Sambal sotong with coconut rice. Limited daily batch.', { rice: .18, sotong: .1, sambal: .03, santan: .05, egg: 1 }],
      ['Mi Goreng Mamak', 'Noodles', 7, 'Wok-fried noodles with egg, tofu and sweet chilli.', { mee: .25, egg: 1, sambal: .02 }],
      ['Karipap Daging (3 pcs)', 'Snacks', 3, 'Hot curry puffs with spiced beef and potato.', { puff: 3 }],
      ['Teh Tarik', 'Drinks', 3, 'Pulled milk tea, hot or iced.', { tea: 1 }], ['Air Sirap Bandung', 'Drinks', 2.5, 'Rose syrup and milk over ice.', { sirap: .05 }], ['Air Mineral 500ml', 'Drinks', 1.5, 'Chilled mineral water.', { water: 1 }]],
  },
  {
    email: 'demo@dapurpakdin.my', owner: 'Zainuddin Hashim', phone: '0135550222', delivery: false, fee: 0,
    name: 'Dapur Pak Din', location: 'Fakulti Komputing', description: 'Western and grill favourites: chicken chop, burgers and pasta.',
    inv: [['chop', 'Chicken chop fillet', 'ingredient', 'pcs', 18, 8], ['patty', 'Beef patty', 'ingredient', 'pcs', 22, 10], ['bun', 'Burger buns', 'ingredient', 'pcs', 9, 12], ['fries', 'French fries', 'ingredient', 'kg', 6, 3],
      ['pasta', 'Spaghetti', 'ingredient', 'kg', 3, 1.5], ['cheese', 'Cheese slices', 'ingredient', 'pcs', 30, 15], ['pepper', 'Black pepper sauce', 'ingredient', 'L', 2.5, 1], ['bolo', 'Bolognese sauce', 'ingredient', 'L', 1.4, 1],
      ['slaw', 'Coleslaw', 'ingredient', 'kg', 0, 1], ['lemon', 'Lemon tea premix', 'ingredient', 'sachet', 34, 15], ['water', 'Mineral water 500ml', 'ready', 'btl', 5, 12]],
    menu: [['Chicken Chop', 'Western', 12.9, 'Grilled chicken chop, black pepper sauce, fries and coleslaw.', { chop: 1, fries: .15, slaw: .06, pepper: .08 }],
      ['Cheese Beef Burger', 'Western', 9.9, 'Beef patty, melted cheese and house sauce in a toasted bun.', { patty: 1, bun: 1, cheese: 1, fries: .1 }],
      ['Spaghetti Bolognese', 'Pasta', 10.5, 'Slow-cooked beef bolognese over spaghetti.', { pasta: .15, bolo: .12 }], ['Cheesy Fries', 'Sides', 5.5, 'Crinkle fries with warm cheese dip.', { fries: .2, cheese: 1 }],
      ['Ais Lemon Tea', 'Drinks', 3.5, 'Fresh lemon tea over ice.', { lemon: 1 }], ['Air Mineral 500ml', 'Drinks', 1.5, 'Chilled mineral water.', { water: 1 }]],
  },
]
const STUDENTS = ['Nur Aisyah binti Rahman', 'Muhammad Haziq Iskandar', 'Lim Wei Jie', 'Priya Nair', 'Ahmad Danial Hakimi', 'Siti Humaira Zulkifli', 'Farhan Syazwan', 'Tan Jia Hui', 'Arif Haikal', 'Kavitha Subramaniam']
const METHODS = ['DuitNow QR', 'Online Banking (FPX)', "Touch 'n Go eWallet", 'Cash on pickup']

async function seed() {
  const d = { users: [], profiles: [], vendors: [], inventory: [], menu: [], recipes: [], orders: [], items: [], events: [], seq: 1000 }
  db = d
  const addUser = async (email, pw, role, full_name, phone) => {
    const id = uuid(), salt = uuid()
    d.users.push({ id, email, salt, hash: await hashPw(pw, salt) })
    d.profiles.push({ id, role, full_name, phone, whatsapp: phone, created_at: new Date().toISOString() })
    return id
  }
  const demoStudent = await addUser('student@demo.my', 'demo1234', 'customer', 'Aina Sofea', '0175550999')
  const fillers = STUDENTS.map((n, i) => { const id = uuid(); d.profiles.push({ id, role: 'customer', full_name: n, phone: '01' + (2 + (i % 6)) + '555' + String(1000 + i * 37), whatsapp: '01' + (2 + (i % 6)) + '555' + String(1000 + i * 37), created_at: new Date().toISOString() }); return id }).concat(demoStudent)
  const rnd = (n) => Math.floor(Math.random() * n)

  for (const sp of VENDOR_SPECS) {
    const oid = await addUser(sp.email, 'demo1234', 'vendor', sp.owner, sp.phone)
    const vid = uuid()
    d.vendors.push({ id: vid, owner_id: oid, name: sp.name, description: sp.description, location: sp.location, phone: sp.phone, whatsapp: sp.phone, logo_url: null, is_open: true, offers_delivery: sp.delivery, delivery_fee: 0, prep_minutes: sp.prep || 20, delivery_zones: sp.delivery ? ZONES : [], payment_options: sp.delivery ? sampleQr(sp.name) : {}, created_at: new Date().toISOString() })
    const ids = {}
    sp.inv.forEach(([k, name, kind, unit, quantity, reorder_level]) => { ids[k] = uuid(); d.inventory.push({ id: ids[k], vendor_id: vid, name, kind, unit, quantity, reorder_level, available: true }) })
    const menuIds = sp.menu.map(([name, category, price, description, recipe]) => {
      const id = uuid()
      d.menu.push({ id, vendor_id: vid, name, description, category, price, image_url: null, available: true, created_at: new Date().toISOString() })
      Object.entries(recipe).forEach(([k, quantity]) => d.recipes.push({ menu_item_id: id, inventory_item_id: ids[k], quantity }))
      return id
    })
    const pick = () => {
      const n = 1 + rnd(3), lines = []
      for (let i = 0; i < n; i++) { const m = menuIds[rnd(menuIds.length)]; if (!lines.find((l) => l.id === m)) lines.push({ id: m, quantity: 1 + rnd(2) }) }
      return lines
    }
    // older, finished orders so reports have history (stock for these is already accounted for)
    for (let day = 14; day >= 1; day--) {
      const n = 3 + rnd(4)
      for (let k = 0; k < n; k++) {
        const when = new Date(); when.setDate(when.getDate() - day); when.setHours(8 + rnd(9), rnd(60), 0, 0)
        const o = rawOrder(fillers[rnd(fillers.length)], vid, pick(), METHODS[rnd(3)], when.toISOString())
        o.status = rnd(12) === 0 ? 'Cancelled' : 'Completed'
        if (o.status === 'Completed') markPaid(o, when.toISOString())
        o.stock_deducted = o.status === 'Completed' ? {} : null
      }
    }
    // today: live orders in different states
    const states = ['Pending', 'Pending', 'Confirmed', 'Preparing', 'Ready for Pickup', 'Completed', 'Completed', 'Cancelled']
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
    states.forEach((st, i) => {
      const o = rawOrder(fillers[i % fillers.length], vid, pick(), METHODS[i % 4], new Date(Date.now() - Math.min(nowMin, 12 + i * 14) * 60000).toISOString(), sp.delivery && i % 3 === 1 ? { delivery: 'Block B, Room ' + (200 + i * 7), zone: ZONES[i % 3] } : {})
      if (st !== 'Pending') { try { applyStatus(o, st) } catch { /* sold out in demo stock; leave as pending */ } }
      if (['Confirmed', 'Preparing', 'Ready for Pickup', 'Completed'].includes(o.status) && i % 3 !== 0) markPaid(o, o.created_at)
      if (o.status === 'Pending' && i === 0) o.payment_claimed = o.payment_method !== 'Cash on pickup'
    })
  }
  return d
}

/* ---------- shared rules (mirror schema.sql) ---------- */
function orderable(m) {
  if (!m.available) return false
  return !db.recipes.filter((r) => r.menu_item_id === m.id).some((r) => { const i = db.inventory.find((x) => x.id === r.inventory_item_id); return !i || !i.available || Number(i.quantity) < Number(r.quantity) })
}
function etaFor(vendorId, zone) {
  const v = db.vendors.find((x) => x.id === vendorId)
  const travel = zone ? zone.minutes : 0
  return { travel_minutes: travel, eta_min: (v.prep_minutes || 20) + travel, eta_max: (v.prep_minutes || 20) + travel + 10 }
}
function rawOrder(customerId, vendorId, lines, method, created_at, opts = {}) {
  const p = db.profiles.find((x) => x.id === customerId)
  const o = { id: uuid(), order_no: ++db.seq, vendor_id: vendorId, customer_id: customerId, customer_name: p.full_name, customer_phone: p.phone, customer_whatsapp: p.whatsapp, status: 'Pending', pickup_time: 'ASAP', ...etaFor(vendorId, opts.zone), payment_method: method, payment_status: 'unpaid', payment_claimed: false, payment_ref: null, paid_at: null, note: '', fulfilment: opts.delivery ? 'delivery' : 'pickup', delivery_address: opts.delivery || '', delivery_zone: opts.delivery ? opts.zone.name : '', delivery_fee: opts.delivery ? opts.zone.fee : 0, payment_proof: null, total: 0, stock_deducted: null, created_at }
  lines.forEach((l) => {
    const m = db.menu.find((x) => x.id === l.id)
    db.items.push({ id: uuid(), order_id: o.id, menu_item_id: m.id, name: m.name, price: m.price, quantity: l.quantity })
    o.total = +(o.total + m.price * l.quantity).toFixed(2)
  })
  o.total = +(o.total + o.delivery_fee).toFixed(2)
  db.orders.push(o)
  return o
}
function markPaid(o, at, method, ref) {
  o.payment_status = 'paid'; o.payment_claimed = false; o.paid_at = at
  if (method) o.payment_method = method
  o.payment_ref = ref || 'PAY-' + o.order_no
  db.events.push({ id: uuid(), order_id: o.id, vendor_id: o.vendor_id, kind: 'payment', amount: o.total, method: o.payment_method, reference: o.payment_ref, created_at: at })
}
// STOCK RULE: deduct once when first Confirmed (or later); return stock on Pending/Cancelled.
function applyStatus(o, status) {
  const want = ['Confirmed', 'Preparing', 'Ready for Pickup', 'Completed'].includes(status)
  if (want && !o.stock_deducted) {
    const need = {}
    db.items.filter((i) => i.order_id === o.id).forEach((it) => db.recipes.filter((r) => r.menu_item_id === it.menu_item_id).forEach((r) => { need[r.inventory_item_id] = (need[r.inventory_item_id] || 0) + r.quantity * it.quantity }))
    const short = Object.entries(need).filter(([id, q]) => db.inventory.find((i) => i.id === id).quantity < q - 1e-9).map(([id]) => db.inventory.find((i) => i.id === id).name)
    if (short.length) throw new Error('Not enough stock: ' + short.join(', '))
    Object.entries(need).forEach(([id, q]) => { const i = db.inventory.find((x) => x.id === id); i.quantity = +(i.quantity - q).toFixed(3) })
    o.stock_deducted = need
  } else if (!want && o.stock_deducted) {
    Object.entries(o.stock_deducted).forEach(([id, q]) => { const i = db.inventory.find((x) => x.id === id); if (i) i.quantity = +(i.quantity + q).toFixed(3) })
    o.stock_deducted = null
  }
  o.status = status
}

const ready = (async () => {
  try { db = JSON.parse(localStorage.getItem(KEY)) } catch { db = null }
  if (!db) { db = await seed(); persist() }
  try { session = localStorage.getItem(SKEY) } catch { session = null }
  if (session && !db.profiles.find((p) => p.id === session)) session = null
})()

const myProfile = () => db.profiles.find((p) => p.id === session)
async function vendorCtx() {
  await ready
  const p = myProfile()
  const v = p?.role === 'vendor' && db.vendors.find((x) => x.owner_id === session)
  if (!v) throw new Error('Please log in first')
  return v
}
const withItems = (o) => ({ ...clone(o), order_items: clone(db.items.filter((i) => i.order_id === o.id)) })
const save = (r) => { persist(); return r }

/* ---------- auth ---------- */
async function createAccount(email, password, role, full_name, phone, whatsapp) {
  await ready
  email = email.trim().toLowerCase()
  if (password.length < 6) throw new Error('Password should be at least 6 characters.')
  if (db.users.find((u) => u.email === email)) throw new Error('That email is already registered. Try logging in.')
  const id = uuid(), salt = uuid()
  db.users.push({ id, email, salt, hash: await hashPw(password, salt) })
  db.profiles.push({ id, role, full_name, phone, whatsapp, created_at: new Date().toISOString() })
  return id
}
export async function signUpVendor(f) {
  const id = await createAccount(f.email, f.password, 'vendor', f.ownerName, f.phone, f.whatsapp)
  const logo_url = f.logoFile ? await readFile(f.logoFile) : null
  db.vendors.push({ id: uuid(), owner_id: id, name: f.businessName, description: f.description, location: f.location, phone: f.phone, whatsapp: f.whatsapp, logo_url, is_open: true, payment_options: {}, created_at: new Date().toISOString() })
  persist(); setSession(id)
  return { needsConfirmation: false }
}
export async function signUpCustomer(f) {
  const id = await createAccount(f.email, f.password, 'customer', f.fullName, f.phone, f.whatsapp)
  persist(); setSession(id)
  return { needsConfirmation: false }
}
export async function signIn(email, password) {
  await ready
  const u = db.users.find((x) => x.email === email.trim().toLowerCase())
  if (!u || (await hashPw(password, u.salt)) !== u.hash) throw new Error('Invalid login credentials')
  setSession(u.id)
}
export async function signOut() { await ready; setSession(null) }
export function onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb) }
export async function getSession() {
  await ready
  const p = myProfile()
  if (!p) return { user: null, profile: null, vendor: null }
  const u = db.users.find((x) => x.id === session)
  return { user: { id: session, email: u.email }, profile: clone(p), vendor: p.role === 'vendor' ? clone(db.vendors.find((v) => v.owner_id === session)) : null }
}
export async function updatePassword(password) {
  await ready
  if (password.length < 6) throw new Error('Password should be at least 6 characters.')
  const u = db.users.find((x) => x.id === session)
  u.salt = uuid(); u.hash = await hashPw(password, u.salt); persist()
}
export async function updateProfile(patch) {
  await ready
  const p = myProfile(); if (!p) throw new Error('Please log in first')
  ;['full_name', 'phone', 'whatsapp'].forEach((k) => { if (k in patch) p[k] = patch[k] })
  persist()
}
export async function uploadImage(file) { return readFile(file) }

/* ---------- public ---------- */
export async function listVendors() { await ready; return clone([...db.vendors].sort((a, b) => a.name.localeCompare(b.name))) }
export async function getVendor(id) { await ready; return clone(db.vendors.find((v) => v.id === id) || null) }
export async function listMenuPublic(vendorId) {
  await ready
  return clone(db.menu.filter((m) => m.vendor_id === vendorId).map((m) => ({ ...m, orderable: orderable(m) })).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)))
}

/* ---------- vendor ---------- */
export async function updateVendor(patch) {
  const v = await vendorCtx()
  ;['name', 'description', 'location', 'phone', 'whatsapp', 'logo_url', 'is_open', 'offers_delivery', 'delivery_fee', 'payment_options', 'prep_minutes', 'delivery_zones'].forEach((k) => { if (k in patch) v[k] = patch[k] })
  persist()
}
export async function listMenuMine() {
  const v = await vendorCtx()
  return clone(db.menu.filter((m) => m.vendor_id === v.id).map((m) => ({ ...m, recipe: db.recipes.filter((r) => r.menu_item_id === m.id).map((r) => ({ inventory_item_id: r.inventory_item_id, quantity: r.quantity })) })).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)))
}
export async function saveMenuItem(item) {
  const v = await vendorCtx()
  let m = item.id && db.menu.find((x) => x.id === item.id && x.vendor_id === v.id)
  if (!m) { m = { id: uuid(), vendor_id: v.id, created_at: new Date().toISOString() }; db.menu.push(m) }
  Object.assign(m, { name: item.name, description: item.description, category: item.category, price: item.price, image_url: item.image_url || null, available: item.available })
  db.recipes = db.recipes.filter((r) => r.menu_item_id !== m.id)
  ;(item.recipe || []).forEach((r) => { if (db.inventory.find((i) => i.id === r.inventory_item_id && i.vendor_id === v.id)) db.recipes.push({ menu_item_id: m.id, inventory_item_id: r.inventory_item_id, quantity: r.quantity }) })
  return save(m.id)
}
export async function deleteMenuItem(id) {
  const v = await vendorCtx()
  db.menu = db.menu.filter((m) => !(m.id === id && m.vendor_id === v.id))
  db.recipes = db.recipes.filter((r) => r.menu_item_id !== id)
  db.items.forEach((i) => { if (i.menu_item_id === id) i.menu_item_id = null })
  persist()
}
export async function setMenuAvailable(id, available) { const v = await vendorCtx(); const m = db.menu.find((x) => x.id === id && x.vendor_id === v.id); if (m) m.available = available; persist() }
export async function listInventory() { const v = await vendorCtx(); return clone(db.inventory.filter((i) => i.vendor_id === v.id).sort((a, b) => a.name.localeCompare(b.name))) }
export async function saveInventoryItem(item) {
  const v = await vendorCtx()
  let i = item.id && db.inventory.find((x) => x.id === item.id && x.vendor_id === v.id)
  if (!i) { i = { id: uuid(), vendor_id: v.id, available: true }; db.inventory.push(i) }
  Object.assign(i, { name: item.name, kind: item.kind, unit: item.unit, quantity: item.quantity, reorder_level: item.reorder_level })
  persist()
}
export async function setStock(id, quantity) { const v = await vendorCtx(); const i = db.inventory.find((x) => x.id === id && x.vendor_id === v.id); if (i) i.quantity = quantity; persist() }
export async function setInventoryAvailable(id, available) { const v = await vendorCtx(); const i = db.inventory.find((x) => x.id === id && x.vendor_id === v.id); if (i) i.available = available; persist() }
export async function deleteInventoryItem(id) { const v = await vendorCtx(); db.inventory = db.inventory.filter((i) => !(i.id === id && i.vendor_id === v.id)); db.recipes = db.recipes.filter((r) => r.inventory_item_id !== id); persist() }
export async function listVendorOrders() { const v = await vendorCtx(); return db.orders.filter((o) => o.vendor_id === v.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(withItems) }
export async function listPaymentEvents() { const v = await vendorCtx(); return clone(db.events.filter((e) => e.vendor_id === v.id).sort((a, b) => b.created_at.localeCompare(a.created_at))) }
const ownOrder = async (id) => { const v = await vendorCtx(); const o = db.orders.find((x) => x.id === id && x.vendor_id === v.id); if (!o) throw new Error('Order not found'); return o }
export async function setOrderStatus(id, status) { const o = await ownOrder(id); applyStatus(o, status); persist() }
export async function confirmPayment(id, method, ref) {
  const o = await ownOrder(id)
  if (o.status === 'Cancelled') throw new Error('This order was cancelled')
  if (o.payment_status === 'paid') throw new Error('This order is already marked as paid')
  markPaid(o, new Date().toISOString(), method, ref && ref.trim()); persist()
}
export async function markRefunded(id) {
  const o = await ownOrder(id)
  if (o.status !== 'Cancelled' || o.payment_status !== 'paid') throw new Error('Only cancelled, paid orders can be refunded')
  o.payment_status = 'refunded'
  db.events.push({ id: uuid(), order_id: o.id, vendor_id: o.vendor_id, kind: 'refund', amount: o.total, method: o.payment_method, reference: o.payment_ref, created_at: new Date().toISOString() })
  persist()
}

/* ---------- customer ---------- */
export async function placeOrder({ vendorId, items, method, note, fulfilment = 'pickup', address = '', zone = '' }) {
  await ready
  const p = myProfile()
  if (!p) throw new Error('Please log in first')
  if (p.role !== 'customer') throw new Error('Only student accounts can place orders')
  const v = db.vendors.find((x) => x.id === vendorId)
  if (!v) throw new Error('That business was not found')
  if (!v.is_open) throw new Error(`${v.name} is not taking orders right now`)
  if (!items?.length) throw new Error('Your cart is empty')
  if (!METHODS.includes(method)) throw new Error('Choose a payment method')
  if (fulfilment === 'delivery') {
    if (!v.offers_delivery) throw new Error(`${v.name} does not offer delivery`)
    if (!address.trim()) throw new Error('Enter your room or block')
    var zoneObj = (v.delivery_zones || []).find((z) => z.name === zone)
    if (!zoneObj) throw new Error(`${v.name} does not deliver to that kolej`)
  }
  const lines = items.map((it) => {
    const m = db.menu.find((x) => x.id === it.menu_item_id && x.vendor_id === vendorId)
    if (!m) throw new Error('An item is no longer on the menu')
    if (!orderable(m)) throw new Error(`${m.name} is sold out`)
    if (!(it.quantity >= 1 && it.quantity <= 20)) throw new Error('Invalid quantity')
    return { id: m.id, quantity: it.quantity }
  })
  const o = rawOrder(session, vendorId, lines, method, new Date().toISOString(), fulfilment === 'delivery' ? { delivery: address.trim().slice(0, 200), zone: zoneObj } : {})
  o.note = (note || '').slice(0, 300)
  return save(o.id)
}
export async function listMyOrders() {
  await ready
  if (!session) throw new Error('Please log in first')
  return db.orders.filter((o) => o.customer_id === session).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((o) => {
    const v = db.vendors.find((x) => x.id === o.vendor_id)
    return { ...withItems(o), vendors: { name: v.name, location: v.location, whatsapp: v.whatsapp, phone: v.phone, payment_options: v.payment_options || {} } }
  })
}
export async function proofUrl(path) { return path }
export async function claimPayment(id, ref, proofFile) {
  await ready
  const o = db.orders.find((x) => x.id === id && x.customer_id === session && x.payment_status === 'unpaid' && x.status !== 'Cancelled')
  if (!o) throw new Error('Order not found')
  o.payment_claimed = true; if (ref && ref.trim()) o.payment_ref = ref.trim(); if (proofFile) o.payment_proof = await readFile(proofFile); persist()
}
export async function cancelMyOrder(id) {
  await ready
  const o = db.orders.find((x) => x.id === id && x.customer_id === session && x.status === 'Pending')
  if (!o) throw new Error('Only orders the vendor has not confirmed yet can be cancelled')
  o.status = 'Cancelled'; persist()
}
