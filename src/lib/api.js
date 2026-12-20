// All database and auth calls live here. Every call goes to Supabase; row level security
// (supabase/schema.sql) decides what each signed-in user is allowed to read or change.
import { supabase, isConfigured } from './supabase.js'

export const mode = 'supabase'
export { isConfigured }
export const demoAccounts = null

const unwrap = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}
const ext = (file) => (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')

async function uid() {
  const { data } = await supabase.auth.getUser()
  if (!data.user) throw new Error('Please log in first')
  return data.user.id
}
let vendorIdCache = null
async function myVendorId() {
  const owner = await uid()
  if (vendorIdCache?.owner === owner) return vendorIdCache.id
  const row = unwrap(await supabase.from('vendors').select('id').eq('owner_id', owner).maybeSingle())
  if (!row) throw new Error('No business is linked to this account')
  vendorIdCache = { owner, id: row.id }
  return row.id
}

/* ---------- auth ---------- */
export async function uploadImage(file, folder = 'misc') {
  const owner = await uid()
  const path = `${owner}/${folder}-${Date.now()}.${ext(file)}`
  const { error } = await supabase.storage.from('media').upload(path, file, { upsert: true })
  if (error) throw new Error(error.message)
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}

export async function signUpVendor(f) {
  const { data, error } = await supabase.auth.signUp({
    email: f.email,
    password: f.password,
    options: {
      data: {
        role: 'vendor', full_name: f.ownerName, phone: f.phone, whatsapp: f.whatsapp,
        business_name: f.businessName, description: f.description, location: f.location,
      },
    },
  })
  if (error) throw new Error(error.message)
  if (data.user && data.user.identities?.length === 0) throw new Error('This email already has a Vendora account. A customer account and a business account need different emails, so use another email, or log in if it is yours.')
  if (data.session && f.logoFile) {
    try {
      const url = await uploadImage(f.logoFile, 'logo')
      await supabase.from('vendors').update({ logo_url: url }).eq('owner_id', data.user.id)
    } catch {
      /* the logo can be added later in Business Profile */
    }
  }
  return { needsConfirmation: !data.session, logoSkipped: !data.session && Boolean(f.logoFile) }
}

export async function signUpCustomer(f) {
  const { data, error } = await supabase.auth.signUp({
    email: f.email,
    password: f.password,
    options: { data: { role: 'customer', full_name: f.fullName, phone: f.phone, whatsapp: f.whatsapp } },
  })
  if (error) throw new Error(error.message)
  if (data.user && data.user.identities?.length === 0) throw new Error('This email already has a Vendora account. A customer account and a business account need different emails, so use another email, or log in if it is yours.')
  return { needsConfirmation: !data.session }
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message)
}
export async function signOut() {
  vendorIdCache = null
  await supabase.auth.signOut()
}
export function onAuthChange(cb) {
  const { data } = supabase.auth.onAuthStateChange(() => cb())
  return () => data.subscription.unsubscribe()
}
export async function getSession() {
  const { data } = await supabase.auth.getSession()
  const user = data.session?.user
  if (!user) return { user: null, profile: null, vendor: null }
  const profile = unwrap(await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle())
  let vendor = null
  if (profile?.role === 'vendor') vendor = unwrap(await supabase.from('vendors').select('*').eq('owner_id', user.id).maybeSingle())
  return { user: { id: user.id, email: user.email }, profile, vendor }
}
export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw new Error(error.message)
}
export async function updateProfile(patch) {
  unwrap(await supabase.from('profiles').update(patch).eq('id', await uid()))
}

/* ---------- vendors and menus (public) ---------- */
export async function listVendors() {
  return unwrap(await supabase.from('vendors').select('*').order('name'))
}
export async function getVendor(id) {
  return unwrap(await supabase.from('vendors').select('*').eq('id', id).maybeSingle())
}
export async function listMenuPublic(vendorId) {
  return unwrap(await supabase.from('menu_public').select('*').eq('vendor_id', vendorId).order('category').order('name'))
}

/* ---------- vendor: business ---------- */
export async function updateVendor(patch) {
  unwrap(await supabase.from('vendors').update(patch).eq('id', await myVendorId()))
}

/* ---------- vendor: menu ---------- */
export async function listMenuMine() {
  const rows = unwrap(
    await supabase.from('menu_items').select('*, menu_item_ingredients(inventory_item_id, quantity)')
      .eq('vendor_id', await myVendorId()).order('category').order('name'),
  )
  return rows.map(({ menu_item_ingredients, ...m }) => ({ ...m, recipe: menu_item_ingredients || [] }))
}
export async function saveMenuItem(item) {
  const vendor_id = await myVendorId()
  const row = {
    vendor_id, name: item.name, description: item.description, category: item.category,
    price: item.price, image_url: item.image_url || null, available: item.available,
  }
  let id = item.id
  if (id) unwrap(await supabase.from('menu_items').update(row).eq('id', id))
  else id = unwrap(await supabase.from('menu_items').insert(row).select('id').single()).id
  unwrap(await supabase.from('menu_item_ingredients').delete().eq('menu_item_id', id))
  if (item.recipe?.length)
    unwrap(await supabase.from('menu_item_ingredients').insert(item.recipe.map((r) => ({ menu_item_id: id, inventory_item_id: r.inventory_item_id, quantity: r.quantity }))))
  return id
}
export async function deleteMenuItem(id) {
  unwrap(await supabase.from('menu_items').delete().eq('id', id))
}
export async function setMenuAvailable(id, available) {
  unwrap(await supabase.from('menu_items').update({ available }).eq('id', id))
}

/* ---------- vendor: inventory ---------- */
export async function listInventory() {
  return unwrap(await supabase.from('inventory_items').select('*').eq('vendor_id', await myVendorId()).order('name'))
}
export async function saveInventoryItem(item) {
  const row = {
    name: item.name, kind: item.kind, unit: item.unit, quantity: item.quantity,
    reorder_level: item.reorder_level, available: item.available ?? true,
    unit_cost: item.unit_cost === '' || item.unit_cost == null ? null : Number(item.unit_cost),
  }
  if (item.id) unwrap(await supabase.from('inventory_items').update(row).eq('id', item.id))
  else unwrap(await supabase.from('inventory_items').insert({ ...row, vendor_id: await myVendorId() }))
}
export async function setStock(id, quantity) {
  unwrap(await supabase.from('inventory_items').update({ quantity }).eq('id', id))
}
export async function setInventoryAvailable(id, available) {
  unwrap(await supabase.from('inventory_items').update({ available }).eq('id', id))
}
export async function deleteInventoryItem(id) {
  unwrap(await supabase.from('inventory_items').delete().eq('id', id))
}

/* ---------- vendor: orders and payments ---------- */
export async function listVendorOrders() {
  return unwrap(
    await supabase.from('orders').select('*, order_items(*)').eq('vendor_id', await myVendorId())
      .order('created_at', { ascending: false }).limit(500),
  )
}
export async function listPaymentEvents() {
  return unwrap(await supabase.from('payment_events').select('*').eq('vendor_id', await myVendorId()).order('created_at', { ascending: false }).limit(300))
}
export async function setOrderStatus(id, status) {
  unwrap(await supabase.rpc('set_order_status', { p_order: id, p_status: status }))
}
export async function confirmPayment(id, method, ref) {
  unwrap(await supabase.rpc('confirm_payment', { p_order: id, p_method: method, p_ref: ref || null }))
}
export async function rejectPayment(id, reason) {
  unwrap(await supabase.rpc('reject_payment', { p_order: id, p_reason: reason || null }))
}
export async function markRefunded(id) {
  unwrap(await supabase.rpc('mark_refunded', { p_order: id }))
}

/* ---------- customer: orders ---------- */
export async function placeOrder({ vendorId, items, method, note, fulfilment = 'pickup', address = '', zone = '', schedule = null }) {
  return unwrap(await supabase.rpc('place_order', { p_vendor: vendorId, p_items: items, p_method: method, p_note: note || '', p_fulfilment: fulfilment, p_address: address, p_zone: zone, p_schedule: schedule }))
}
export async function listMyOrders() {
  return unwrap(
    await supabase.from('orders').select('*, order_items(*), vendors(name, location, whatsapp, phone, payment_options)')
      .eq('customer_id', await uid()).order('created_at', { ascending: false }).limit(100),
  )
}
// Optional photo of the transfer receipt. It goes into a private bucket; only the student and this stall can open it.
export async function claimPayment(id, ref, proofFile) {
  let proof = null
  if (proofFile) {
    proof = `${await uid()}/${id}-${Date.now()}.${ext(proofFile)}`
    const { error } = await supabase.storage.from('proofs').upload(proof, proofFile, { upsert: true })
    if (error) throw new Error(error.message)
  }
  unwrap(await supabase.rpc('claim_payment', { p_order: id, p_ref: ref || null, p_proof: proof }))
}
export async function setDeliveryPhoto(id, file) {
  if (!file) throw new Error('Add a photo of where you left the food')
  const path = `${await uid()}/delivery-${id}-${Date.now()}.${ext(file)}`
  const { error } = await supabase.storage.from('proofs').upload(path, file, { upsert: true })
  if (error) throw new Error(error.message)
  unwrap(await supabase.rpc('set_delivery_photo', { p_order: id, p_photo: path }))
}
export async function proofUrl(path) {
  const { data, error } = await supabase.storage.from('proofs').createSignedUrl(path, 3600)
  if (error) throw new Error(error.message)
  return data.signedUrl
}
export async function cancelMyOrder(id) {
  unwrap(await supabase.rpc('cancel_my_order', { p_order: id }))
}

/* ---------- notifications (written by database triggers; you only read them and mark them read) ---------- */
export async function listNotifications() {
  return unwrap(await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(30))
}
export async function markNotificationsRead(ids) {
  let q = supabase.from('notifications').update({ read: true }).eq('read', false)
  if (ids?.length) q = q.in('id', ids)
  unwrap(await q)
}

/* ---------- student favourites ---------- */
export async function listFavourites() {
  const [v, i] = await Promise.all([supabase.from('favourite_vendors').select('vendor_id'), supabase.from('favourite_items').select('menu_item_id')])
  return { vendors: unwrap(v).map((r) => r.vendor_id), items: unwrap(i).map((r) => r.menu_item_id) }
}
export async function setFavouriteVendor(vendorId, on) {
  const customer_id = await uid()
  unwrap(on ? await supabase.from('favourite_vendors').upsert({ customer_id, vendor_id: vendorId }) : await supabase.from('favourite_vendors').delete().match({ customer_id, vendor_id: vendorId }))
}
export async function setFavouriteItem(itemId, on) {
  const customer_id = await uid()
  unwrap(on ? await supabase.from('favourite_items').upsert({ customer_id, menu_item_id: itemId }) : await supabase.from('favourite_items').delete().match({ customer_id, menu_item_id: itemId }))
}
export async function listFavouriteDishes() {
  const { items } = await listFavourites()
  if (!items.length) return []
  return unwrap(await supabase.from('menu_public').select('*').in('id', items))
}
