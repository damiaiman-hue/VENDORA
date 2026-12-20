import { useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { Link, Redirect, useRouter } from '../lib/router.jsx'
import { Avatar, Icon, ToastProvider } from '../lib/ui.jsx'
import { owes, stockState } from '../lib/util.js'
import { Brand, FullPageLoading, LoginPage, VendorRegister } from '../auth/AuthPages.jsx'
import { useVendorData, VendorDataProvider } from './data.jsx'
import { GuideReturnPrompt } from './SetupGuide.jsx'
import VendorOverview from './Overview.jsx'
import VendorOrders from './Orders.jsx'
import VendorPayments from './Payments.jsx'
import VendorInventory from './Inventory.jsx'
import VendorMenu from './MenuManager.jsx'
import VendorReports from './Reports.jsx'
import NotificationBell from '../lib/Notifications.jsx'
import { VendorProfile, VendorSettings } from './ProfileSettings.jsx'

const NAV = [
  ['/business', 'Overview', 'dash'], ['/business/orders', 'Orders', 'orders'], ['/business/payments', 'Payments', 'pay'],
  ['/business/inventory', 'Inventory', 'inv'], ['/business/menu', 'Menu Management', 'menu'], ['/business/reports', 'Sales Reports', 'rep'],
  ['/business/profile', 'Business Profile', 'user'], ['/business/settings', 'Settings', 'gear'],
]
const PAGES = {
  '/business': VendorOverview, '/business/orders': VendorOrders, '/business/payments': VendorPayments, '/business/inventory': VendorInventory,
  '/business/menu': VendorMenu, '/business/reports': VendorReports, '/business/profile': VendorProfile, '/business/settings': VendorSettings,
}

function Shell({ path }) {
  const { vendor, logout } = useAuth()
  const { navigate } = useRouter()
  const { orders, inventory, error } = useVendorData()
  const [open, setOpen] = useState(false)
  const badge = {
    '/business/orders': orders.filter((o) => o.status === 'Pending').length,
    '/business/payments': orders.filter(owes).length,
    '/business/inventory': inventory.filter((i) => stockState(i) !== 'ok').length,
  }
  const Page = PAGES[path] || VendorOverview
  return (
    <div className={'vshell' + (open ? ' open' : '')}>
      <aside className="vside" aria-label="Business navigation">
        <Brand to="/business" />
        <nav className="vnav">
          {NAV.map(([to, label, icon]) => (
            <Link key={to} to={to} aria-current={path === to ? 'page' : undefined} onClick={() => setOpen(false)}><Icon name={icon} />{label}{badge[to] > 0 && <span className="badge">{badge[to]}</span>}</Link>
          ))}
          <button onClick={async () => { await logout(); navigate('/business/login') }}><Icon name="out" />Logout</button>
        </nav>
        <div className="vbiz"><Avatar src={vendor.logo_url} name={vendor.name} size={38} /><span style={{ minWidth: 0 }}><b className="ellip">{vendor.name}</b><small>{vendor.is_open ? 'Accepting orders' : 'Closed'}</small></span></div>
      </aside>
      <div className="vscrim" onClick={() => setOpen(false)} />
      <div style={{ minWidth: 0 }}>
        <div className="vtop"><button className="menubtn" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="ham" />Menu</button><b className="vtop-name">{vendor.name}</b><NotificationBell /></div>
        <div className="vmain">
          {error && <div className="note note-err" style={{ marginBottom: 16 }}><Icon name="alert" />Could not refresh your data: {error}</div>}
          <Page />
          <GuideReturnPrompt />
          <nav className="pagenav" aria-label="All sections">
            <p className="eyebrow">Go to</p>
            {NAV.map(([to, label], i) => (
              <Link key={to} to={to} aria-current={path === to ? 'page' : undefined} onClick={() => window.scrollTo({ top: 0 })}><span className="n">{String(i + 1).padStart(2, '0')}.</span>{label}{badge[to] > 0 && <span className="badge">{badge[to]}</span>}</Link>
            ))}
          </nav>
        </div>
      </div>
    </div>
  )
}

export default function VendorPortal({ path }) {
  const { user, profile, vendor, loading } = useAuth()
  if (loading) return <FullPageLoading />
  const signedIn = Boolean(user && profile?.role === 'vendor' && vendor)
  if (path === '/business/register') return signedIn ? <Redirect to="/business" /> : <VendorRegister />
  if (!signedIn) return <LoginPage role="vendor" />
  if (path === '/business/login') return <Redirect to="/business" />
  return <ToastProvider><VendorDataProvider><Shell path={path} /></VendorDataProvider></ToastProvider>
}
