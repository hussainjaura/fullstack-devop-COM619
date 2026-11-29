import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth.js'
import { api } from '../lib/api.js'

// edit profile card on the profile page, changes your name, email and bio:
// the profile picture bit goes in here as well next:
export default function ProfileForm({ onDone }) {
  const { user, updateUser } = useAuth()
  const [form, setForm] = useState({ name: user.name, email: user.email, bio: '' })
  const [currentPassword, setCurrentPassword] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // /auth/me doesnt have the bio so the full profile is loaded when the form opens:
  useEffect(() => {
    const controller = new AbortController()
    api('/me', { signal: controller.signal }).then(
      result => { if (!controller.signal.aborted) { setForm({ name: result.data.name, email: result.data.email, bio: result.data.bio }); setLoaded(true) } },
      failure => { if (!controller.signal.aborted) setError(failure.message) },
    )
    return () => controller.abort()
  }, [])

  // the password box only shows up if you change your email:
  const emailChanged = form.email.trim().toLowerCase() !== user.email

  function change(e) {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.name.trim()) return setError('Your name cant be empty.')
    setBusy(true)
    setError(null)
    try {
      const body = { name: form.name.trim(), email: form.email.trim(), bio: form.bio.trim() }
      if (emailChanged) body.currentPassword = currentPassword
      const result = await api('/me', { method: 'PATCH', body })
      updateUser(result.data)
      onDone()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card profile-form" onSubmit={handleSubmit} aria-label="Edit profile">
      <h2>Edit profile</h2>
      {error && <p role="alert" className="form-error">{error}</p>}
      {/* waits for the profile first so what you type doesnt get wiped when it loads: */}
      {loaded ? (
        <>
          <label>Name <input type="text" name="name" value={form.name} onChange={change} required maxLength={80} /></label>
          <label>Email <input type="email" name="email" value={form.email} onChange={change} required maxLength={254} /></label>
          {emailChanged && (
            <label>Current password
              <input type="password" name="currentPassword" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
            </label>
          )}
          <label>Bio
            <textarea name="bio" rows="3" maxLength={500} placeholder="A bit about you and what you like to cook" value={form.bio} onChange={change} />
          </label>
        </>
      ) : (
        !error && <p role="status">Loading your profile…</p>
      )}
      <div className="comment-edit-actions">
        <button type="button" className="btn btn-outline btn-small" onClick={onDone}>Cancel</button>
        {loaded && <button type="submit" className="btn btn-primary btn-small" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>}
      </div>
    </form>
  )
}
