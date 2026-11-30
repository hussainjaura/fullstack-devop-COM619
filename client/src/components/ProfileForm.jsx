import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth.js'
import { api, shrinkImage, uploadAvatar } from '../lib/api.js'
import Avatar from './Avatar.jsx'

// edit profile card on the profile page, changes your name, email and bio:
// the profile picture is at the top and saves straight away when you pick one:
export default function ProfileForm({ onDone }) {
  const { user, updateUser } = useAuth()
  const [form, setForm] = useState({ name: user.name, email: user.email, bio: '' })
  const [currentPassword, setCurrentPassword] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  // shows the picture you picked straight away while it uploads:
  const [preview, setPreview] = useState(null)
  const [pictureBusy, setPictureBusy] = useState(false)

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

  // the old preview url is let go once a new one replaces it so the browser doesnt keep it in memory:
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function handlePicture(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return setError('Use a PNG, JPEG or WebP picture.')
    setError(null)
    setPreview(URL.createObjectURL(file))
    setPictureBusy(true)
    try {
      const result = await uploadAvatar(await shrinkImage(file))
      updateUser({ avatarUrl: result.data.avatarUrl })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPreview(null)
      setPictureBusy(false)
    }
  }

  async function removePicture() {
    setError(null)
    setPictureBusy(true)
    try {
      await api('/me/avatar', { method: 'DELETE' })
      updateUser({ avatarUrl: null })
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPictureBusy(false)
    }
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
      {/* picture row, the label works as the button and the file input inside it is hidden by .upload-btn: */}
      <div className="photo-row">
        <Avatar name={user.name} url={preview || user.avatarUrl} />
        <div className="photo-actions">
          <label className="btn btn-outline btn-small upload-btn">
            {pictureBusy ? 'Uploading…' : user.avatarUrl ? 'Change picture' : 'Upload picture'}
            <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Profile picture" disabled={pictureBusy} onChange={handlePicture} />
          </label>
          {user.avatarUrl && <button type="button" className="btn btn-ghost btn-small" disabled={pictureBusy} onClick={removePicture}>Remove picture</button>}
        </div>
      </div>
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
