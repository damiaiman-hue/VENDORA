import * as api from './api.js'
import { Icon } from './ui.jsx'

// Says plainly where this data lives. In preview it is only this browser; with Supabase it is a real shared database.
export default function StorageNote() {
  const preview = api.mode === 'local'
  return (
    <div className={'storage-note' + (preview ? ' preview' : '')}>
      <Icon name={preview ? 'alert' : 'check'} size={20} />
      <div>
        <b>{preview ? 'Preview data: saved in this browser only' : 'Saved in your Vendora database'}</b>
        <p className="muted small" style={{ marginTop: 2 }}>{preview
          ? 'Accounts, orders and photos made here stay on this device. They do not appear on other phones or computers, other people cannot see them, and clearing your browser data erases them.'
          : 'Your account and data are stored in Supabase, so you can log in from any device.'}</p>
      </div>
    </div>
  )
}
