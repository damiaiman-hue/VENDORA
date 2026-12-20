import * as api from './lib/api.js'
import { AuthProvider, useAuth } from './lib/auth.jsx'
import { Redirect, Router, matchPath, useRouter } from './lib/router.jsx'
import { ToastProvider } from './lib/ui.jsx'
import { CustomerSignup, FullPageLoading, LoginPage, RoleChooser } from './auth/AuthPages.jsx'
import CustomerLayout from './customer/Layout.jsx'
import { ExplorePage, HomePage, ShopPage } from './customer/Discover.jsx'
import CartPage from './customer/Cart.jsx'
import FavouritesPage from './customer/Favourites.jsx'
import MyOrdersPage from './customer/MyOrders.jsx'
import AccountPage from './customer/Account.jsx'
import VendorPortal from './vendor/VendorPortal.jsx'

function CustomerSite({ path }) {
  const { user, profile, loading } = useAuth()
  if (loading) return <FullPageLoading />
  if (path === '/start' || (path === '/' && !user)) return <RoleChooser />
  if (path === '/' && profile?.role === 'vendor' && !profile.is_customer) return <Redirect to="/business" />
  if (path === '/login') return <LoginPage role="customer" />
  if (path === '/signup') return <CustomerSignup />
  const shop = matchPath('/shop/:id', path)
  return (
    <ToastProvider>
      <CustomerLayout>
        {shop ? <ShopPage key={shop.id} id={shop.id} />
          : path === '/explore' ? <ExplorePage />
          : path === '/favourites' ? <FavouritesPage />
          : path === '/cart' ? <CartPage />
          : path === '/orders' ? <MyOrdersPage />
          : path === '/account' ? <AccountPage />
          : <HomePage />}
      </CustomerLayout>
    </ToastProvider>
  )
}

function Routes() {
  const { path } = useRouter()
  return path.startsWith('/business') ? <VendorPortal path={path} /> : <CustomerSite path={path} />
}

function SetupNeeded() {
  return (
    <div className="auth-main" style={{ minHeight: '100dvh' }}>
      <div className="auth-card">
        <h2>Connect Supabase to start</h2>
        <p>Copy <code>.env.example</code> to <code>.env.local</code>, add your Supabase project URL and anon key, run <code>supabase/schema.sql</code> in the SQL editor, then restart <code>npm run dev</code>. The README has the full steps.</p>
      </div>
    </div>
  )
}

export default function App() {
  if (api.mode === 'supabase' && !api.isConfigured) return <SetupNeeded />
  return (
    <>
      {api.mode === 'local' && <div className="preview-bar"><b>Preview mode.</b> Everything here is stored only in this browser on this device. It is not shared with other devices or people, and clearing your browser data erases it. Accounts and data persist across devices only when the app is connected to Supabase.</div>}
      <AuthProvider><Router><Routes /></Router></AuthProvider>
    </>
  )
}
