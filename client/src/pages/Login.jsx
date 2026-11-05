import { Link } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout.jsx'
import AccountForm from '../components/AccountForm.jsx'

export default function Login() {
  return (
    <AuthLayout>
      <AccountForm />
      <p className="auth-switch">
        New here? <Link to="/signup">Create an account</Link> · <Link to="/">Keep browsing as a guest</Link>
      </p>
    </AuthLayout>
  )
}
