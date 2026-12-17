import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as api from './api.js'

const AuthCtx = createContext(null)
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, profile: null, vendor: null })
  const refresh = useCallback(async () => {
    try {
      setState({ loading: false, ...(await api.getSession()) })
    } catch {
      setState({ loading: false, user: null, profile: null, vendor: null })
    }
  }, [])
  useEffect(() => {
    refresh()
    return api.onAuthChange(refresh)
  }, [refresh])
  const logout = useCallback(async () => { await api.signOut(); await refresh() }, [refresh])
  return <AuthCtx.Provider value={{ ...state, refresh, logout }}>{children}</AuthCtx.Provider>
}
