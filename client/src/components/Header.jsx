import { Link, NavLink, useLocation } from 'react-router-dom'
import { getCurrentUser } from '../data/auth.js'

function Header() {
  // useLocation makes the header re-render after every page change;
  // so it picks up the user straight after logging in or out:
  useLocation()
  const user = getCurrentUser()

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="logo">Solent Spoon</Link>
        {/* linking all the links: */}
        <nav>
          <NavLink to="/" end>Recipes</NavLink>
          <NavLink to="/recipes/new">New recipe</NavLink>
          {/* logged in users get their avatar instead of the log in and sign up links: */}
          {user ? (
            <NavLink to="/profile" className="avatar header-avatar" aria-label="My profile">
              {user.name.charAt(0).toUpperCase()}
            </NavLink>
          ) : (
            <>
              <NavLink to="/login">Log in</NavLink>
              <NavLink to="/signup" className="btn">Sign up</NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

export default Header
