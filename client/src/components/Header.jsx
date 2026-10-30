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
        {/* logo mark from the design folder with the name next to it like figma: */}
        <Link to="/" className="logo">
          <img src="/logo.svg" alt="" width="36" height="36" />
          solent spoon
        </Link>
        {/* linking all the links: */}
        <nav>
          <NavLink to="/" end>Browse</NavLink>
          <NavLink to="/recipes/new" className="btn btn-primary">+ New recipe</NavLink>
          {/* logged in users get their avatar instead of the log in and sign up links: */}
          {user ? (
            <NavLink to="/profile" className="avatar header-avatar" aria-label="My profile">
              {user.name.charAt(0).toUpperCase()}
            </NavLink>
          ) : (
            <>
              <NavLink to="/login" className="btn btn-outline">Log in</NavLink>
              <NavLink to="/signup" className="btn btn-primary">Sign up</NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

export default Header
