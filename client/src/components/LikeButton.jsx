import { useState } from 'react'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.js'

// the red Liked · 203 pill from the figma recipe page:
// the count and whether you liked it come from the api now instead of localStorage:
function LikeButton({ recipe }) {
  const { user } = useAuth()
  const [liked, setLiked] = useState(Boolean(recipe.likedByMe))
  const [count, setCount] = useState(recipe.likeCount || 0)
  const [busy, setBusy] = useState(false)

  // PUT adds the like and DELETE takes it off, the number only changes once the api says ok:
  async function toggle() {
    setBusy(true)
    try {
      await api(`/recipes/${recipe.id}/like`, { method: liked ? 'DELETE' : 'PUT' })
      setCount(liked ? count - 1 : count + 1)
      setLiked(!liked)
    } catch {
      // if it fails the button just stays how it was:
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className={`btn pill like-btn ${liked ? 'liked' : ''}`}
      aria-pressed={liked}
      // guests can see the count but have to log in to like:
      disabled={!user || busy}
      title={user ? undefined : 'Log in to like recipes'}
      onClick={toggle}
    >
      {liked ? '♥ Liked' : '♡ Like'} · {count}
    </button>
  )
}

export default LikeButton
