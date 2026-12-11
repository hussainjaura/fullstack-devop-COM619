import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../lib/auth.js'
import RecipeList from '../components/RecipeList.jsx'
import ProfileForm from '../components/ProfileForm.jsx'
import Avatar from '../components/Avatar.jsx'
import { api } from '../lib/api.js'

export default function Profile() {
  const { user, loading, error, updateUser } = useAuth()
  // the edit form is hidden until you press edit profile:
  const [editing, setEditing] = useState(false)
  // /auth/me doesnt send the bio so it gets loaded from /me once you're logged in:
  useEffect(() => {
    if (!user?.id) return
    api('/me').then(result => updateUser({ bio: result.data.bio }), () => {})
  }, [user?.id])
  if (loading) return <p role="status">Checking your session…</p>
  if (error) return <p role="alert">{error}</p>
  if (!user) return <Navigate to="/login" state={{ from: '/profile' }} replace />
  return <div>
    {/* big picture next to the name at the top: */}
    <div className="profile-top">
      <Avatar name={user.name} url={user.avatarUrl} className="avatar-lg" />
      <div>
        <h1>My profile</h1>
        <p>Welcome, {user.name}.</p>
        {/* the bio only shows if you've written one: */}
        {user.bio && <p className="meta">{user.bio}</p>}
      </div>
    </div>
    {editing
      ? <ProfileForm onDone={() => setEditing(false)} />
      : <button type="button" className="btn btn-outline" onClick={() => setEditing(true)}>Edit profile</button>}
    <section aria-labelledby="saved-heading"><h2 id="saved-heading">Favourite recipes</h2><RecipeList key={`saved-${user.id}`} endpoint="/me/favorites" /></section>
    <section aria-labelledby="mine-heading"><h2 id="mine-heading">My recipes</h2><RecipeList key={`mine-${user.id}`} endpoint="/me/recipes" /></section>
  </div>
}
