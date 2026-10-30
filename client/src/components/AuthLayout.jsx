import { NavLink } from 'react-router-dom'

// shared layout for the log in and sign up pages like the figma sign up screen:
// green panel on the left with the selling points, the form goes on the right:
function AuthLayout({ children }) {
  return (
    <section className="auth-page">
      <div className="auth-panel">
        <h1>Your recipes, all in one place.</h1>
        <ul className="auth-points">
          <li>Share recipes publicly or keep them private</li>
          <li>Like and save favourites from other cooks</li>
          <li>Switch to dark mode or US units any time</li>
        </ul>
        <p className="auth-footer">Apache 2.0 · COM619 DevOps</p>
      </div>

      <div className="auth-form">
        {/* the two tabs at the top are just links between the two pages: */}
        <nav className="auth-tabs" aria-label="Log in or sign up">
          <NavLink to="/login">Log in</NavLink>
          <NavLink to="/signup">Sign up</NavLink>
        </nav>
        {children}
      </div>
    </section>
  )
}

export default AuthLayout
