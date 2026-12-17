import { useCallback, useEffect, useRef, useState } from 'react'

// Loads data once, and (optionally) refreshes it quietly every `every` ms so statuses stay current.
export function useLoad(fn, deps = [], every = 0) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const fnRef = useRef(fn)
  fnRef.current = fn
  const run = useCallback(async (quiet) => {
    if (!quiet) setState((s) => ({ ...s, loading: true }))
    try {
      const data = await fnRef.current()
      setState({ data, error: null, loading: false })
    } catch (e) {
      setState((s) => ({ data: quiet ? s.data : null, error: e.message || 'Something went wrong', loading: false }))
    }
  }, [])
  useEffect(() => {
    run(false)
    if (!every) return undefined
    const t = setInterval(() => { if (!document.hidden) run(true) }, every)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return { ...state, reload: () => run(true) }
}
