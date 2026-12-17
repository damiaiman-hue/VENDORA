import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as api from '../lib/api.js'

const Ctx = createContext(null)
export const useVendorData = () => useContext(Ctx)

// Loads this business's orders, stock, menu and payments once, then keeps them fresh.
export function VendorDataProvider({ children }) {
  const [d, setD] = useState({ loading: true, error: null, orders: [], inventory: [], menu: [], events: [] })
  const reload = useCallback(async () => {
    try {
      const [orders, inventory, menu, events] = await Promise.all([api.listVendorOrders(), api.listInventory(), api.listMenuMine(), api.listPaymentEvents()])
      setD({ loading: false, error: null, orders, inventory, menu, events })
    } catch (e) {
      setD((s) => ({ ...s, loading: false, error: e.message }))
    }
  }, [])
  useEffect(() => {
    reload()
    const t = setInterval(() => { if (!document.hidden) reload() }, 8000)
    return () => clearInterval(t)
  }, [reload])
  return <Ctx.Provider value={{ ...d, reload }}>{children}</Ctx.Provider>
}
