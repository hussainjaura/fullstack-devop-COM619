import { Link, NavLink } from 'react-router-dom'

function Header() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="logo">Solent Spoon</Link>
        {/* linking all the links: */}
        <nav>
          <NavLink to="/">Recipes</NavLink>
          <NavLink to="/recipes/new">New recipe</NavLink>
          <NavLink to="/profile">Profile</NavLink>
          <NavLink to="/login">Log in</NavLink>
          <NavLink to="/signup" className="btn">Sign up</NavLink>
        </nav>
      </div>
    </header>
  )
}

export default Header
