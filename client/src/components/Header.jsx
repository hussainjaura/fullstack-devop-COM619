import { Link, NavLink } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../lib/auth.js'
import { getPreferences, savePreferences } from '../data/preferences.js'

function Header() {
  const { user, loading, logout } = useAuth()
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [darkMode, setDarkMode] = useState(
    () => getPreferences().darkMode
  )

  function toggleTheme() {
    const nextMode = !darkMode
    savePreferences({ darkMode: nextMode })
    setDarkMode(nextMode)
  }

  async function signOut() {
    setBusy(true)
    setError(null)

    try {
      await logout()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <header className="site-header">
      <div className="container header-inner">
        {/* logo mark from the design folder with the name next to it like figma: */}
        <Link to="/" className="logo">
          <img src="/logo.svg" alt="" width="36" height="36" />
          solent spoon
        </Link>
        {/* linking all the links: */}
        <nav>
          <button
            type="button"
            className = "btn btn-outline"
            onClick = {toggleTheme}
            
            >
              {darkMode ? 'Light mode' : 'Dark mode'}
          </button>

          <NavLink to="/" end>Browse</NavLink>
          <NavLink to="/recipes/new" className="btn btn-primary">+ New recipe</NavLink>
          {/* logged in users get their avatar instead of the log in and sign up links: */}
          {!loading && (user ? (
            <>
            <NavLink to="/profile" className="avatar header-avatar" aria-label="My profile">
              {user.name.charAt(0).toUpperCase()}
            </NavLink>
              <button type="button" className="btn btn-outline" disabled={busy} onClick={signOut}>Log out</button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="btn btn-outline">Log in</NavLink>
              <NavLink to="/signup" className="btn btn-primary">Sign up</NavLink>
            </>
          ))}
        </nav>
      </div>
      {error && <p className="container" role="alert">{error}</p>}
    </header>
  )
}

export default Header
