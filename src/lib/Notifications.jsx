import { useEffect, useRef, useState } from 'react'
import * as api from './api.js'
import { useLoad } from './hooks.js'
import { useRouter } from './router.jsx'
import { Icon, useToast } from './ui.jsx'

const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  return m < 1 ? 'Just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

// Bell with an unread count. Checks for new notifications every 8 seconds while the page is open.
// (This is polling, not push: nothing arrives when the app is closed.)
export default function NotificationBell() {
  const { data, reload } = useLoad(() => api.listNotifications(), [], 8000)
  const { navigate } = useRouter()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const seen = useRef(null)
  const box = useRef(null)
  const list = data || []
  const unread = list.filter((n) => !n.read)

  useEffect(() => {
    if (!data) return
    if (seen.current === null) { seen.current = new Set(list.map((n) => n.id)); return }
    list.filter((n) => !seen.current.has(n.id)).forEach((n) => { seen.current.add(n.id); if (!n.read) toast(n.title) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  async function openOne(n) {
    setOpen(false)
    try { if (!n.read) { await api.markNotificationsRead([n.id]); reload() } } catch { /* the link still works */ }
    if (n.link) navigate(n.link)
  }
  async function readAll() { try { await api.markNotificationsRead(); reload() } catch (e) { toast(e.message, 'err') } }

  return (
    <div className="bellwrap" ref={box}>
      <button className="bell" onClick={() => setOpen(!open)} aria-label={`Notifications${unread.length ? `, ${unread.length} unread` : ''}`} aria-expanded={open}>
        <Icon name="bell" />{unread.length > 0 && <span className="count">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
      {open && (
        <div className="bellpop" role="dialog" aria-label="Notifications">
          <header><b>Notifications</b>{unread.length > 0 && <button className="linkish" onClick={readAll}>Mark all as read</button>}</header>
          {list.length === 0 ? <p className="empty-n">Nothing yet. New orders, ready orders and low stock will appear here.</p>
            : list.map((n) => (
              <button key={n.id} className={'notif' + (n.read ? '' : ' unread')} onClick={() => openOne(n)}>
                <i className="dot" aria-hidden="true" />
                <span><b>{n.title}</b>{n.body && <span className="b">{n.body}</span>}<time>{ago(n.created_at)}</time></span>
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
