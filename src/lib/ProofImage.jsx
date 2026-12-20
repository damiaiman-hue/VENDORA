import { useEffect, useState } from 'react'
import * as api from './api.js'

// Payment receipt photo. The stored value is a private path, so we ask for a short-lived link.
export default function ProofImage({ path, alt = 'Payment receipt from the student', what = 'receipt' }) {
  const [url, setUrl] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let on = true
    setUrl(null); setErr('')
    api.proofUrl(path).then((u) => on && setUrl(u)).catch((e) => on && setErr(e.message))
    return () => { on = false }
  }, [path])
  if (err) return <p className="muted small">Could not load the {what}: {err}</p>
  if (!url) return <p className="muted small">Loading {what}…</p>
  return <a href={url} target="_blank" rel="noopener noreferrer" className="proof" title="Open full size"><img src={url} alt={alt} /></a>
}
