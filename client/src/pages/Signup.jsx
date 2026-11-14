import { Link } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout.jsx'
import AccountForm from '../components/AccountForm.jsx'

export default function Signup() {
  return (
    <AuthLayout>
      <AccountForm signup />
      <p className="auth-switch">
        Already have an account? <Link to="/login">Log in</Link> · <Link to="/">Keep browsing as a guest</Link>
      </p>
    </AuthLayout>
  )
}
