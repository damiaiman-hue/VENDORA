import { useEffect, useState } from 'react'

// What a business owner has ticked off or skipped in the setup guide. Kept in this browser only,
// because it is a convenience (like a remembered tab), not business data. The ticks themselves are worked out
// from the real profile, stock and menu.
const mem = {}
const key = (id) => 'vendora.guide.' + id
export function readGuide(id) {
  try {
    const raw = localStorage.getItem(key(id))
    const f = raw ? JSON.parse(raw) : {}
    if (localStorage.getItem('vendora.guide.hidden.' + id) === '1') f.hidden = true   // older single-flag version
    return { ...mem[id], ...f }
  } catch { return { ...mem[id] } }
}
export function writeGuide(id, patch) {
  const next = { ...readGuide(id), ...patch }
  mem[id] = next
  try { localStorage.setItem(key(id), JSON.stringify(next)); if (patch.hidden === false) localStorage.removeItem('vendora.guide.hidden.' + id) } catch { /* kept for this visit only */ }
  window.dispatchEvent(new Event('vendora-guide'))
  return next
}
export function useGuideFlags(id) {
  const [f, setF] = useState(() => readGuide(id))
  useEffect(() => {
    const on = () => setF(readGuide(id))
    window.addEventListener('vendora-guide', on)
    return () => window.removeEventListener('vendora-guide', on)
  }, [id])
  return [f, (patch) => writeGuide(id, patch)]
}
