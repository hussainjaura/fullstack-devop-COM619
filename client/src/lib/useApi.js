import { useEffect, useState } from 'react'
import { api } from './api.js'

// bump version to fetch the same path again, the old data stays on screen till the new one comes back:
export function useApi(path, version = 0) {
  const [state, setState] = useState({ path: null, data: null, error: null, loading: true })
  useEffect(() => {
    const controller = new AbortController()
    api(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setState({ path, data, error: null, loading: false }) },
      error => { if (!controller.signal.aborted) setState({ path, data: null, error, loading: false }) },
    )
    return () => controller.abort()
  }, [path, version])
  // Never shows a previous URL's response while the new request is pending:
  return state.path === path ? state : { data: null, error: null, loading: true }
}
