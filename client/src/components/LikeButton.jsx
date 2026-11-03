import { useState } from 'react'
import { isLiked, toggleLike, likeCount } from '../data/likes.js'

// the red Liked · 203 pill from the figma recipe page:
// the number goes up by one straight away when you press it:
function LikeButton({ recipe }) {
  const [liked, setLiked] = useState(() => isLiked(recipe.id))
  // likeCount reads localStorage so it is worked out again after every click:
  const count = likeCount(recipe)

  return (
    <button
      type="button"
      className={`btn pill like-btn ${liked ? 'liked' : ''}`}
      aria-pressed={liked}
      onClick={() => setLiked(toggleLike(recipe.id))}
    >
      {liked ? '♥ Liked' : '♡ Like'} · {count}
    </button>
  )
}

export default LikeButton
