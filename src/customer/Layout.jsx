import { useState } from 'react'
import { useAuth } from '../lib/auth.jsx'
import { Link, useRouter } from '../lib/router.jsx'
import { Icon } from '../lib/ui.jsx'
import NotificationBell from '../lib/Notifications.jsx'
import { Brand } from '../auth/AuthPages.jsx'
import { cartCount, useCart } from './cart.js'

export default function CustomerLayout({ children }) {
  const { user, profile, logout } = useAuth()
  const { path, navigate } = useRouter()
  const [open, setOpen] = useState(false)
  const cart = useCart()
  const n = cartCount(cart)
  const isCustomer = user && (profile?.role === 'customer' || profile?.is_customer)
  const cur = (p) => (path === p || (p !== '/' && path.startsWith(p + '/')) ? 'page' : undefined)
  const go = () => setOpen(false)

  return (
    <>
      <header className="site-top">
        <div className="container site-nav">
          <Brand to="/" />
          <nav className={'site-links' + (open ? ' open' : '')} aria-label="Main">
            <Link to="/home" aria-current={path === '/' || path === '/home' ? 'page' : undefined} onClick={go}>Home</Link>
            <Link to="/explore" aria-current={cur('/explore') || cur('/shop')} onClick={go}>Explore Vendors</Link>
            <Link to="/favourites" aria-current={cur('/favourites')} onClick={go}>Favourites</Link>
            <Link to="/orders" aria-current={cur('/orders')} onClick={go}>My Orders</Link>
            <Link to="/account" aria-current={cur('/account')} onClick={go}>My Account</Link>
            <Link to="/cart" aria-current={cur('/cart')} onClick={go}><Icon name="cart" />Cart {n > 0 && <span className="cart-badge">{n}</span>}</Link>
            {profile?.role === 'vendor' && isCustomer && <Link to="/business" onClick={go}>My business</Link>}
            {isCustomer
              ? <button className="linkish" onClick={async () => { go(); await logout(); navigate('/') }}>Log out</button>
              : <Link to="/start" className="btn btn-primary btn-sm" onClick={go}>Login / Sign Up</Link>}
          </nav>
          {isCustomer && <NotificationBell />}
          <button className="btn btn-icon nav-toggle" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}><Icon name="ham" /></button>
        </div>
      </header>
      <main className="container">{children}</main>
      <footer className="container foot">
        <nav className="pagenav" aria-label="All sections">
          <p className="eyebrow">Go to</p>
          {[['/home', 'Home'], ['/explore', 'Explore Vendors'], ['/favourites', 'Favourites'], ['/orders', 'My Orders'], ['/account', 'My Account'], ['/cart', 'Cart']].map(([to, label], i) => (
            <Link key={to} to={to} onClick={() => window.scrollTo({ top: 0 })}><span className="n">{String(i + 1).padStart(2, '0')}.</span>{label}</Link>
          ))}
        </nav>
        <div className="row between">
          <span>VENDORA · UTM FOOD, ORDERED AHEAD</span>
          <Link to="/business/login">Food business? Business portal</Link>
        </div>
      </footer>
    </>
  )
}
