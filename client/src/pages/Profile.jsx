import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.js'
import RecipeList from '../components/RecipeList.jsx'
import ProfileForm from '../components/ProfileForm.jsx'

export default function Profile() {
  const { user, loading, error } = useAuth()
  // the edit form is hidden until you press edit profile:
  const [editing, setEditing] = useState(false)
  if (loading) return <p role="status">Checking your session…</p>
  if (error) return <p role="alert">{error}</p>
  if (!user) return <Navigate to="/login" state={{ from: '/profile' }} replace />
  return <div>
    <h1>My profile</h1>
    <p>Welcome, {user.name}.</p>
    {editing
      ? <ProfileForm onDone={() => setEditing(false)} />
      : <button type="button" className="btn btn-outline" onClick={() => setEditing(true)}>Edit profile</button>}
    <section aria-labelledby="saved-heading"><h2 id="saved-heading">Favourite recipes</h2><RecipeList key={`saved-${user.id}`} endpoint="/me/favorites" /></section>
    <section aria-labelledby="mine-heading"><h2 id="mine-heading">My recipes</h2><RecipeList key={`mine-${user.id}`} endpoint="/me/recipes" /></section>
  </div>
}
