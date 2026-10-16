import { Link, NavLink } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../lib/auth.js'

function Header() {
  const { user, loading, logout } = useAuth()
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  async function signOut() {
    setBusy(true)
    setError(null)
    try { await logout() } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="logo">Solent Spoon</Link>
        {/* linking all the links: */}
        <nav>
          <NavLink to="/">Recipes</NavLink>
          <NavLink to="/profile">Profile</NavLink>
          {!loading && (user ? <button className="btn" disabled={busy} onClick={signOut}>Log out</button> : <>
            <NavLink to="/login">Log in</NavLink>
            <NavLink to="/signup" className="btn">Sign up</NavLink>
          </>)}
        </nav>
      </div>
      {error && <p className="container" role="alert">{error}</p>}
    </header>
  )
}

export default Header
