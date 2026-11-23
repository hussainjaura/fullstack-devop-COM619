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
    <article className="recipe-card">
      <Link to={`/recipes/${recipe.id}`} className="recipe-card-link">
        <div className={`recipe-image thumb-${colour}`}>
          {recipe.imageUrl ? (
            <img src={recipe.imageUrl} alt="" loading="lazy" />
          ) : (
            <span className="recipe-initial" aria-hidden="true">{recipe.title.charAt(0)}</span>
          )}
        </div>

        <div className="recipe-body">
          {/* long titles are cut to two lines by the CSS, the full title is still in the page for screen readers and shows on hover: */}
          <h3 title={recipe.title}>{recipe.title}</h3>
          <p className="author">by {recipe.author}</p>
          <p className="meta recipe-meta">
            <svg className="meta-icon" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 4.5V8l2.25 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            {recipe.time} mins · {recipe.difficulty}
          </p>
        </div>
      </Link>

      {/* the like button sits outside the link so there is no button inside a link: */}
      <div className="recipe-footer">
        <button
          type="button"
          className="like-btn"
          onClick={handleLike}
          disabled={busy || loading}
          aria-pressed={liked}
          aria-label={`Like ${recipe.title}`}
        >
          <span aria-hidden="true">{liked ? '♥' : '♡'}</span>
          {' '}Like · {likeCount}
        </button>

        {error && (
          <p className="card-error" role="alert">{error}</p>
        )}
      </div>
    </article>
  )
}

export default RecipeCard