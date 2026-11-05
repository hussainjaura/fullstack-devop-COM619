import { useState } from 'react'
import { Link } from 'react-router-dom'
import { thumbColour } from '../data/thumbColours.js'
import { api } from '../lib/api.js'
import { useAuth } from '../lib/auth.js'

function RecipeCard({ recipe }) {
  const colour = thumbColour(recipe.id)
  const { user, loading } = useAuth()

  const [liked, setLiked] = useState(recipe.likedByMe ?? false)
  const [likeCount, setLikeCount] = useState(recipe.likeCount ?? 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleLike() {
    if (busy || loading) return

    if (!user) {
      setError('Please log in to like recipes.')
      return
    }

    setBusy(true)
    setError('')

    try {
      await api(`/recipes/${recipe.id}/like`, {
        method: liked ? 'DELETE' : 'PUT',
      })

      setLiked(!liked)
      setLikeCount(count => count + (liked ? -1 : 1))
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="recipe-card">
      <Link to={`/recipes/${recipe.id}`}>
        <div className={`recipe-image thumb-${colour}`}>
          {recipe.imageUrl ? (
            <img src={recipe.imageUrl} alt="" loading="lazy" />
          ) : (
            recipe.title.charAt(0)
          )}
        </div>

        <div className="recipe-body">
          <h3>{recipe.title}</h3>
          <p className="author">by {recipe.author}</p>
          <p className="meta">
            {recipe.time} mins · {recipe.difficulty}
          </p>
        </div>
      </Link>

      <button
        type="button"
        className = "like-btn"
        onClick={handleLike}
        disabled={busy || loading}
        aria-pressed={liked}
        aria-label={`Like ${recipe.title}`}
      >
        <span aria-hidden="true">{liked ? '♥' : '♡'}</span>
        {' '}Like · {likeCount}
      </button>

      {error && (
        <p className="meta" role="alert">{error}</p>
      )}
    </div>
  )
}

export default RecipeCard