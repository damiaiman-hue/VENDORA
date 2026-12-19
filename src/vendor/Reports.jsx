import { useState } from 'react'
import { Empty, Spinner } from '../lib/ui.jsx'
import { isToday, money } from '../lib/util.js'
import { useVendorData } from './data.jsx'

const PERIODS = [['daily', 'Today'], ['weekly', 'Last 7 days'], ['monthly', 'This month']]

export default function VendorReports() {
  const { orders, loading } = useVendorData()
  const [period, setPeriod] = useState('weekly')
  const [hover, setHover] = useState(null)
  if (loading) return <Spinner />

  const now = new Date()
  const days = period === 'daily' ? 1 : period === 'weekly' ? 7 : now.getDate()   // monthly = this calendar month so far
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))
  const inRange = orders.filter((o) => new Date(o.created_at) >= from)
  const live = inRange.filter((o) => o.status !== 'Cancelled')
  const revenue = live.reduce((a, o) => a + Number(o.total), 0)
  const done = inRange.filter((o) => o.status === 'Completed').length
  const cancelled = inRange.filter((o) => o.status === 'Cancelled').length

  // chart buckets: by hour for daily, by day otherwise
  let bars = []
  if (period === 'daily') {
    for (let h = 7; h <= 21; h++) {
      const v = live.filter((o) => isToday(o.created_at) && new Date(o.created_at).getHours() === h).reduce((a, o) => a + Number(o.total), 0)
      bars.push({ label: (h % 12 || 12) + (h >= 12 ? 'p' : 'a'), v, tip: `${h % 12 || 12}${h >= 12 ? ' PM' : ' AM'}: ${money(v)}` })
    }
  } else {
    for (let d = days - 1; d >= 0; d--) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d)
      const v = live.filter((o) => new Date(o.created_at).toDateString() === day.toDateString()).reduce((a, o) => a + Number(o.total), 0)
      bars.push({ label: day.toLocaleDateString('en-GB', days > 7 ? { day: 'numeric' } : { weekday: 'short' }), v, today: d === 0, tip: `${day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}: ${money(v)}` })
    }
  }
  const max = Math.max(...bars.map((b) => b.v), 1)
  const counts = {}
  live.forEach((o) => o.order_items.forEach((i) => { counts[i.name] = (counts[i.name] || 0) + i.quantity }))
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6)
  const topMax = top[0]?.[1] || 1
  const every = Math.ceil(bars.length / 10)

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div className="vhead"><div><p className="eyebrow">NO. 06 · <b>SALES REPORTS</b></p><h1>Sales reports</h1><p className="sub">Based on the orders students have placed with you.</p></div>
        <div className="tabs" role="group" aria-label="Period" style={{ border: 0 }}>{PERIODS.map(([k, l]) => <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>)}</div></div>
      <div className="stats">
        <div className="stat"><span>Total revenue</span><b className="num">{money(revenue)}</b><small>Not counting cancelled orders</small></div>
        <div className="stat"><span>Completed orders</span><b className="num">{done}</b></div>
        <div className="stat"><span>Cancelled orders</span><b className="num">{cancelled}</b></div>
        <div className="stat"><span>Average order</span><b className="num">{money(live.length ? revenue / live.length : 0)}</b></div>
      </div>
      <div className="pagegrid">
        <section className="card">
          <div className="row between" style={{ marginBottom: 16 }}><h3>{period === 'daily' ? 'Sales by hour' : 'Sales by day'}</h3><span className="muted small" aria-live="polite">{hover ?? 'Hover or tap a bar'}</span></div>
          {live.length === 0 ? <Empty title="No sales in this period">Revenue appears here once orders come in.</Empty> : (
            <>
              <div className="bars" role="img" aria-label="Sales chart">
                {bars.map((b, i) => <button key={i} className={b.today ? 'today' : ''} aria-label={b.tip} onMouseEnter={() => setHover(b.tip)} onFocus={() => setHover(b.tip)} onClick={() => setHover(b.tip)} onMouseLeave={() => setHover(null)}><i style={{ height: Math.max(1, (b.v / max) * 100) + '%' }} /></button>)}
              </div>
              <div className="bar-x">{bars.map((b, i) => <span key={i}>{i % every === 0 ? b.label : ''}</span>)}</div>
            </>
          )}
        </section>
        <section className="card">
          <h3 style={{ marginBottom: 8 }}>Most popular items</h3>
          {top.length === 0 ? <p className="muted">No items sold yet.</p> : top.map(([name, n]) => <div className="hbar" key={name}><span className="ellip">{name}</span><span className="t"><i style={{ width: (n / topMax) * 100 + '%' }} /></span><b className="num">{n}</b></div>)}
        </section>
      </div>
    </div>
  )
}
