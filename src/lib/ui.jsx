import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { PAY_LABEL, initials, payState, statusLabel } from './util.js'

const PATHS = {
  home: 'M3 11 12 3l9 8M5 10v10h14V10',
  dash: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  orders: 'M9 2h6v4H9zM16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h6',
  pay: 'M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5M16 13h2',
  inv: 'M21 16V8l-9-5-9 5v8l9 5zM3.3 7 12 12l8.7-5M12 22V12',
  menu: 'M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zm0 0v7',
  rep: 'M3 3v18h18M7 15v3M12 9v9M17 5v13',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  cart: 'M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM20 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M18 6 6 18M6 6l12 12', check: 'M20 6 9 17l-5-5',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  ham: 'M3 12h18M3 6h18M3 18h18', bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0', heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z', redo: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5', pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2', alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  wa: 'M7.9 20A9 9 0 1 0 4 16.1L2 22z', up: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  arrow: 'M5 12h14M12 5l7 7-7 7', store: 'M3 9l1-5h16l1 5M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 12v8h14v-8',
}
export function Icon({ name, size = 18 }) {
  return (
    <svg className="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] || PATHS.store} />
    </svg>
  )
}

export function Spinner({ label = 'Loading…' }) {
  return <div className="loading" role="status"><span className="spin" />{label}</div>
}
export const ErrorNote = ({ children, onRetry }) => (
  <div className="note note-err" role="alert"><Icon name="alert" /><span>{children}</span>{onRetry && <button className="btn btn-sm" onClick={onRetry}>Try again</button>}</div>
)
export const Empty = ({ title, children }) => (
  <div className="empty"><strong>{title}</strong>{children && <p>{children}</p>}</div>
)

export function Field({ id, label, hint, error, children }) {
  return <label id={id} className={'field' + (error ? ' bad' : '')}><span className="field-l">{label}</span>{children}{error ? <span className="field-e" role="alert"><Icon name="alert" size={14} />{error}</span> : hint && <span className="field-h">{hint}</span>}</label>
}

// Password box with a button that shows or hides what you typed.
export function PasswordInput({ value, onChange, autoComplete = 'new-password', id }) {
  const [show, setShow] = useState(false)
  return (
    <span className="pw">
      <input id={id} className="input" type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={onChange} />
      <button type="button" className="pw-t" aria-pressed={show} onClick={(e) => { e.preventDefault(); setShow(!show) }}>{show ? 'Hide' : 'Show'}</button>
    </span>
  )
}

// A clear yes/no question before anything that is hard to undo.
export function ConfirmDialog({ title, children, confirmLabel = 'Confirm', cancelLabel = 'Go back', danger, busy, onConfirm, onCancel }) {
  return (
    <Modal title={title} onClose={onCancel} footer={<><button className="btn" onClick={onCancel} disabled={busy}>{cancelLabel}</button><button className={'btn ' + (danger ? 'btn-solid-danger' : 'btn-primary')} onClick={onConfirm} disabled={busy}>{busy ? 'Please wait…' : confirmLabel}</button></>}>
      <div className="stack" style={{ gap: 8 }}>{children}</div>
    </Modal>
  )
}

export function HeartButton({ on, onClick, label }) {
  return <button type="button" className={'heart' + (on ? ' on' : '')} aria-pressed={on} aria-label={(on ? 'Remove from favourites: ' : 'Add to favourites: ') + label} title={on ? 'Saved to favourites' : 'Save to favourites'} onClick={onClick}><Icon name="heart" size={18} /></button>
}

export function Avatar({ src, name, size = 40 }) {
  return src
    ? <img className="avatar" style={{ width: size, height: size }} src={src} alt="" />
    : <span className="avatar avatar-i" style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials(name)}</span>
}

export const Pill = ({ tone = 'neutral', children }) => <span className={'pill pill-' + tone}>{children}</span>
const STATUS_TONE = { Pending: 'amber', Confirmed: 'orange', Preparing: 'orange', 'Ready for Pickup': 'green', Completed: 'green', Cancelled: 'neutral' }
export const StatusPill = ({ status, delivery }) => <Pill tone={STATUS_TONE[status]}>{statusLabel(status, delivery)}</Pill>
export function PayPill({ order }) {
  const k = payState(order)
  if (k === 'refund_due') return <Pill tone="red">Refund due</Pill>
  if (k === 'cancelled') return <Pill>No payment due</Pill>
  if (k === 'refunded') return <Pill>Refunded</Pill>
  return <Pill tone={{ verified: 'green', rejected: 'red', submitted: 'orange', awaiting: 'amber' }[k]}>{PAY_LABEL[k]}</Pill>
}

export function Modal({ title, onClose, children, footer, wide }) {
  const ref = useRef(null)
  useEffect(() => {
    const on = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', on)
    ref.current?.focus()
    return () => document.removeEventListener('keydown', on)
  }, [onClose])
  return (
    <div className="modal">
      <div className="modal-bk" onClick={onClose} />
      <div className={'sheet' + (wide ? ' sheet-wide' : '')} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <div className="sheet-h"><h2>{title}</h2><button className="btn btn-icon" onClick={onClose} aria-label="Close"><Icon name="x" /></button></div>
        <div className="sheet-b">{children}</div>
        {footer && <div className="sheet-f">{footer}</div>}
      </div>
    </div>
  )
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <i />
    </label>
  )
}

const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const push = useCallback((message, type = 'ok') => {
    const id = Math.random()
    setItems((s) => [...s, { id, message, type }])
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), type === 'err' ? 6500 : 3800)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => <div key={t.id} className={'toast toast-' + t.type}><Icon name={t.type === 'err' ? 'alert' : 'check'} />{t.message}</div>)}
      </div>
    </ToastCtx.Provider>
  )
}

// Reads an image file and shrinks it so uploads stay small.
export function shrinkImage(file, max = 800) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      c.toBlob((b) => resolve(new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.85)
      URL.revokeObjectURL(img.src)
    }
    img.onerror = () => resolve(file)
    img.src = URL.createObjectURL(file)
  })
}

// Image picker with preview. Calls onPick(file) with a resized file.
export function ImagePicker({ preview, name, onPick, label = 'Upload photo', round }) {
  const [local, setLocal] = useState(null)
  const src = local || preview
  return (
    <div className="picker">
      <div className={'picker-prev' + (round ? ' round' : '')}>{src ? <img src={src} alt="" /> : <span>{initials(name || 'New')}</span>}</div>
      <div>
        <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
          <Icon name="up" size={16} />{label}
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            const small = await shrinkImage(f)
            setLocal(URL.createObjectURL(small))
            onPick(small)
          }} />
        </label>
        <p className="field-h">JPG or PNG, shown to students.</p>
      </div>
    </div>
  )
}
