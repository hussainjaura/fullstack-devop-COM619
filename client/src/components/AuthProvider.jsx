import { useEffect, useState } from 'react'
import { AuthContext } from '../lib/auth.js'
import { api, SESSION_EXPIRED } from '../lib/api.js'

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    const invalidate = () => { setUser(null); setError(null) }
    window.addEventListener(SESSION_EXPIRED, invalidate)
    api('/auth/me', { signal: controller.signal }).then(
      result => { if (!controller.signal.aborted) setUser(result.data) },
      failure => { if (!controller.signal.aborted && failure.status !== 401) setError(failure.message) },
    ).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => {
      controller.abort()
      window.removeEventListener(SESSION_EXPIRED, invalidate)
    }
  }, [])
  async function authenticate(action, fields) {
    const result = await api(`/auth/${action}`, { method: 'POST', body: fields })
    setUser(result.data)
    setError(null)
  }
  async function logout() {
    await api('/auth/logout', { method: 'POST' })
    setUser(null)
    setError(null)
  }
  // the edit profile form calls this after saving so the new name shows everywhere straight away:
  function updateUser(changes) {
    setUser(current => (current ? { ...current, ...changes } : current))
  }
  return <AuthContext.Provider value={{ user, loading, error, authenticate, logout, updateUser }}>{children}</AuthContext.Provider>
}
