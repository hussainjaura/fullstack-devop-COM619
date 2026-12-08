import { useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.js'
import { getPreferences, savePreferences } from '../data/preferences.js'
import Avatar from './Avatar.jsx'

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

  const [darkMode, setDarkMode] = useState(
    () => getPreferences().darkMode
  )
  // the menu is only used on small screens, on desktop the links are always shown:
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef(null)

  function toggleTheme() {
    const nextMode = !darkMode
    savePreferences({ darkMode: nextMode })
    setDarkMode(nextMode)
  }

  async function signOut() {
    setBusy(true)
    setError(null)
    setMenuOpen(false)

    try {
      await logout()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  // picking a link closes the phone menu so the new page isn't hidden behind it:
  function closeMenuOnLink(event) {
    if (event.target.closest('a')) setMenuOpen(false)
  }

  // Escape closes the menu and puts focus back on the Menu button:
  function closeMenuOnEscape(event) {
    if (event.key === 'Escape' && menuOpen) {
      setMenuOpen(false)
      menuButton.current?.focus()
    }
  }

  // tabbing past the last link closes the menu so it doesn't stay open behind the page:
  function closeMenuOnFocusOut(event) {
    if (menuOpen && !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
  }

  return (
    <header className="site-header" onKeyDown={closeMenuOnEscape} onBlur={closeMenuOnFocusOut}>
      <div className="container header-inner">
        {/* logo mark from the design folder with the name next to it like figma: */}
        <Link to="/" className="logo">
          <img src="/logo.svg" alt="" width="36" height="36" />
          solent spoon
        </Link>
        {/* search box in the middle of the header like the figma desktop screens: */}
        {/* the api only searches titles and descriptions so it doesnt say ingredients or cooks anymore: */}
        <form className="header-search" role="search" onSubmit={handleSearch}>
          <input
            type="search"
            placeholder="Search recipes"
            aria-label="Search all recipes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>

        <button
          type="button"
          className="menu-toggle"
          ref={menuButton}
          aria-expanded={menuOpen}
          aria-controls="site-nav"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span className="menu-icon" aria-hidden="true" />
          Menu
        </button>

        {/* linking all the links, on phones this becomes the drop-down menu: */}
        <nav
          id="site-nav"
          className={`site-nav ${menuOpen ? 'open' : ''}`}
          aria-label="Main"
          onClick={closeMenuOnLink}
        >
          <NavLink to="/" end className="nav-link">Browse</NavLink>
          <NavLink to="/recipes/new" className="btn nav-new">+ New recipe</NavLink>

          {/* the name stays Dark mode and aria-pressed says whether it is on: */}
          <button
            type="button"
            className="theme-toggle"
            aria-pressed={darkMode}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleTheme}
          >
            <svg className="theme-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              {darkMode ? (
                <>
                  <circle cx="12" cy="12" r="4.5" />
                  <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
                </>
              ) : (
                <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
              )}
            </svg>
            <span className="theme-label">Dark mode</span>
          </button>

          {/* logged in users get their avatar instead of the log in and sign up links: */}
          {/* nothing shows until the session check is done so the buttons don't flash: */}
          {!loading && (user ? (
            <>
              <NavLink to="/profile" className="nav-account">
                <Avatar name={user.name} url={user.avatarUrl} className="header-avatar" />
                <span className="nav-account-label">My profile</span>
              </NavLink>
              <button type="button" className="nav-link nav-logout" disabled={busy} onClick={signOut}>Log out</button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="nav-link">Log in</NavLink>
              <NavLink to="/signup" className="btn btn-primary">Sign up</NavLink>
            </>
          ))}
        </nav>
      </div>
      {error && <p className="container header-error" role="alert">{error}</p>}
    </header>
  )
}

export default Header
