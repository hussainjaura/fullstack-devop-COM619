import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout.jsx'
import { logIn } from '../data/auth.js'

// same layout as the sign up page so the two tabs swap between them:
// this needs adding to the auth endpoint when the backend team has done thier job:
function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  function handleSubmit(e) {
    e.preventDefault()
    // for now it only checks both boxes are filled in, the backend will check the password:
    if (!email.trim() || !password) {
      setError('Please enter your email and password.')
      return
    }
    logIn({ email })
    navigate('/')
  }

  return (
    <AuthLayout>
      <h1>Welcome back</h1>
      {error && <p className="form-error" role="alert">{error}</p>}
      <form onSubmit={handleSubmit} noValidate>
        <label>Email
          <input type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary">Log in</button>
      </form>
      <p className="auth-switch">
        New here? <Link to="/signup">Create an account</Link> · <Link to="/">Keep browsing as a guest</Link>
      </p>
    </AuthLayout>
  )
}

export default Login
