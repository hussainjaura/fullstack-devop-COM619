import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.js'

function Header() {
  // the logged in user comes from the AuthProvider now instead of localStorage:
  // so the header changes straight away after logging in or out:
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // the header search sends you to the home page with ?q= in the url;
  // the home page reads it so the recipes are already filtered when it opens;
  function handleSearch(e) {
    e.preventDefault()
    navigate(query.trim() ? `/?q=${encodeURIComponent(query.trim())}` : '/')
  }

  // log out goes to the api so the session cookie gets cleared on the server too:
  async function signOut() {
    setBusy(true)
    setError(null)
    try { await logout() } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  return (
    <header className="site-header">
      <div className="container header-inner">
        {/* logo mark from the design folder with the name next to it like figma: */}
        <Link to="/" className="logo">
          <img src="/logo.svg" alt="" width="36" height="36" />
          solent spoon
        </Link>
        {/* search box in the middle of the header like the figma desktop screens: */}
        <form className="header-search" role="search" onSubmit={handleSearch}>
          <input
            type="search"
            placeholder="Search recipes, ingredients, cooks"
            aria-label="Search all recipes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        {/* linking all the links: */}
        <nav>
          <NavLink to="/" end>Browse</NavLink>
          <NavLink to="/recipes/new" className="btn btn-primary">+ New recipe</NavLink>
          {/* logged in users get their avatar instead of the log in and sign up links: */}
          {/* nothing shows until the session check is done so the buttons don't flash: */}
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
