import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.js'

export default function AccountForm({ signup = false }) {
  const { user, loading, authenticate } = useAuth()
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const destination = location.state?.from?.startsWith('/') && !location.state.from.startsWith('//') ? location.state.from : '/profile'
  if (loading) return <p role="status">Checking your session…</p>
  if (user) return <Navigate to={destination} replace />
  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError(null)
    try {
      await authenticate(signup ? 'register' : 'login', fields)
      navigate(destination, { replace: true })
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <section className="form-page">
    <h1>{signup ? 'Sign up' : 'Log in'}</h1>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={submit}>
      {signup && <label>Username <input name="username" autoComplete="username" required maxLength={80} /></label>}
      <label>Email <input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
      <label>Password <input type="password" name="password" autoComplete={signup ? 'new-password' : 'current-password'} required minLength={signup ? 12 : 1} maxLength={128} /></label>
      {signup && <p className="meta">Use at least 12 characters for your password.</p>}
      {signup && <label className="checkbox-label">
        <input type="checkbox" required />
        I agree to the terms and privacy notice.
      </label>}
      <button type="submit" className="btn" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}</button>
    </form>
  </section>
}
