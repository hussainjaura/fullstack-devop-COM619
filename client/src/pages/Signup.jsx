import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout.jsx'
import { signUp, validateSignup } from '../data/auth.js'

// sign up page from the figma design with the checks shown under each box:
// this needs connecting to the auth backend endpoint when backend is done:
function Signup() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [errors, setErrors] = useState({})

  function handleSubmit(e) {
    e.preventDefault()
    const found = validateSignup({ name, email, password, agreed })
    setErrors(found)
    // only carry on when there are no errors left:
    if (Object.keys(found).length > 0) return

    signUp({ name, email })
    navigate('/profile')
  }

  return (
    <AuthLayout>
      <h1>Create your account</h1>
      <form onSubmit={handleSubmit} noValidate>
        <label>Display name
          <input
            type="text"
            placeholder="e.g. Hussain"
            value={name}
            aria-invalid={!!errors.name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {errors.name && <p className="field-error">{errors.name}</p>}

        <label>Email
          <input
            type="email"
            placeholder="you@example.com"
            value={email}
            aria-invalid={!!errors.email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {errors.email && <p className="field-error">{errors.email}</p>}

        <label>Password
          <input
            type="password"
            value={password}
            aria-invalid={!!errors.password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {errors.password && <p className="field-error">{errors.password}</p>}

        <label className="checkbox-label">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          I agree to the terms and privacy notice.
        </label>
        {errors.agreed && <p className="field-error">{errors.agreed}</p>}

        <button type="submit" className="btn btn-primary">Create account</button>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login">Log in</Link> · <Link to="/">Keep browsing as a guest</Link>
      </p>
    </AuthLayout>
  )
}

export default Signup
