import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { thumbColour } from '../data/thumbColours.js'
import { api, getFavouriteIds, FAVOURITES_CHANGED } from '../lib/api.js'
import { useAuth } from '../lib/auth.js'

function RecipeCard({ recipe }) {
  const colour = thumbColour(recipe.id)
  const { user, loading } = useAuth()

  const [liked, setLiked] = useState(recipe.likedByMe ?? false)
  const [likeCount, setLikeCount] = useState(recipe.likeCount ?? 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // null means we are still checking the favourites list for this recipe:
  const [favourited, setFavourited] = useState(null)
  const [favBusy, setFavBusy] = useState(false)

  // once we know who is logged in look up if this recipe is in their favourites:
  useEffect(() => {
    if (loading) return
    if (!user) {
      setFavourited(false)
      return
    }
    let cancelled = false
    getFavouriteIds(user.id).then(
      ids => { if (!cancelled) setFavourited(ids.has(String(recipe.id))) },
      () => { if (!cancelled) setFavourited(false) },
    )
    return () => { cancelled = true }
  }, [user, loading, recipe.id])

  // if the same recipe is on another card means in both profile lists then copy the change over here too:
  useEffect(() => {
    const onChange = e => { if (e.detail.id === String(recipe.id)) setFavourited(e.detail.favourited) }
    window.addEventListener(FAVOURITES_CHANGED, onChange)
    return () => window.removeEventListener(FAVOURITES_CHANGED, onChange)
  }, [recipe.id])

  // same idea as the like button, PUT adds it to favourites and DELETE takes it off:
  // it then shows up under Favourite recipes on the profile page:
  async function handleFavourite() {
    if (favBusy || loading) return

    if (!user) {
      setError('Please log in to favourite recipes.')
      return
    }

    setFavBusy(true)
    setError('')

    try {
      await api(`/recipes/${recipe.id}/favorite`, {
        method: favourited ? 'DELETE' : 'PUT',
      })

      // update the saved list too so other cards and the next page load agree with this one:
      const ids = await getFavouriteIds(user.id).catch(() => null)
      if (ids && favourited) ids.delete(String(recipe.id))
      else if (ids) ids.add(String(recipe.id))
      setFavourited(!favourited)
      window.dispatchEvent(new CustomEvent(FAVOURITES_CHANGED, { detail: { id: String(recipe.id), favourited: !favourited } }))
    } catch (error) {
      setError(error.message)
    } finally {
      setFavBusy(false)
    }
  }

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
          {/* only you can see your private ones so this shows up in my recipes: */}
          {(recipe.visibility === 'private' || recipe.tags?.includes('private')) && <span className="private-pill">Private</span>}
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

        {/* favourite button uses the same pill look as the like button so no new css was needed: */}
        <button
          type="button"
          className="like-btn"
          onClick={handleFavourite}
          disabled={favBusy || loading || favourited === null}
          aria-pressed={Boolean(favourited)}
          aria-label={`Favourite ${recipe.title}`}
        >
          <span aria-hidden="true">{favourited ? '★' : '☆'}</span>
          {' '}{favourited ? 'Favourited' : 'Favourite'}
        </button>

        {error && (
          <p className="card-error" role="alert">{error}</p>
        )}
      </div>
    </article>
  )
}

export default RecipeCard