import { useEffect, useState } from 'react'
import { etaInfo } from './util.js'
import { Icon } from './ui.jsx'

// Delivery-app style estimate. Re-renders every 30 seconds so the minutes count down.
export default function EtaBanner({ order }) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t) }, [])
  const e = etaInfo(order)
  if (!e) return null
  return (
    <div className={'eta' + (e.done ? ' done' : '')}>
      <Icon name={e.done ? 'check' : 'clock'} size={22} />
      <div><b>{e.title}</b><span>{e.sub}</span></div>
    </div>
  )
}
