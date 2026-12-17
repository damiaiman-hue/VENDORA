// Tiny hash router so the app needs no extra dependency. Customer site lives at "/", vendors at "/business".
import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const RouterCtx = createContext(null)
const readHash = () => {
  try { return window.location.hash.replace(/^#/, '') || '/' } catch { return '/' }
}

export function Router({ children }) {
  const [raw, setRaw] = useState(readHash())
  useEffect(() => {
    const on = () => setRaw(readHash())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const navigate = useCallback((to) => {
    setRaw(to)
    try { window.location.hash = to } catch { /* hash not writable here; state still updates */ }
    window.scrollTo(0, 0)
  }, [])
  const [path, qs = ''] = raw.split('?')
  return <RouterCtx.Provider value={{ path, query: new URLSearchParams(qs), navigate }}>{children}</RouterCtx.Provider>
}

export const useRouter = () => useContext(RouterCtx)

export function Link({ to, children, className, onClick, ...rest }) {
  const { navigate } = useRouter()
  return (
    <a href={'#' + to} className={className} {...rest}
      onClick={(e) => { e.preventDefault(); onClick?.(e); navigate(to) }}>
      {children}
    </a>
  )
}

// matchPath('/shop/:id', '/shop/abc') -> { id: 'abc' }
export function matchPath(pattern, path) {
  const a = pattern.split('/').filter(Boolean)
  const b = path.split('/').filter(Boolean)
  if (a.length !== b.length) return null
  const params = {}
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i])
    else if (a[i] !== b[i]) return null
  }
  return params
}

export function Redirect({ to }) {
  const { navigate } = useRouter()
  useEffect(() => { navigate(to) }, [to, navigate])
  return null
}
