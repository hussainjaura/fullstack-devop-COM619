import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApi } from '../lib/useApi.js'
import { useAuth } from '../lib/auth.js'
import { api, isRecipeSaved } from '../lib/api.js'

function FavoriteButton({ id }) {
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    isRecipeSaved(id, controller.signal).then(
      value => { if (!controller.signal.aborted) setSaved(value) },
      failure => { if (!controller.signal.aborted) setError(failure.message) },
    )
    return () => controller.abort()
  }, [id])
  async function toggle() {
    setBusy(true)
    setError(null)
    try {
      await api(`/recipes/${id}/favorite`, { method: saved ? 'DELETE' : 'PUT' })
      setSaved(!saved)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <div>
    {error && <p role="alert">{error}</p>}
    <button className="btn" disabled={busy || saved === null} onClick={toggle}>{saved === null ? 'Checking saved recipes…' : saved ? 'Unsave recipe' : 'Save recipe'}</button>
  </div>
}

import { thumbColour } from '../data/thumbColours.js'
import { getPreferences, formatTemperature } from '../data/preferences.js'

export default function RecipeDetail() {
  const { id } = useParams()
  const { user, loading: authLoading } = useAuth()
  const { data, loading, error } = useApi(`/recipes/${encodeURIComponent(id)}`)
  if (loading) return <p role="status">Loading recipe…</p>
  if (error) return <p role="alert">{error.message}</p>
  const recipe = data.data
  const label = recipe.recipeCategory || recipe.tags?.join(' · ')
  const { oven } = getPreferences()

  return (
    <section className="recipe-detail">
      <Link to="/" className="back-link">← Back to recipes</Link>

      {/* photo on the left and the title and info on the right like in figma: */}
      <div className="detail-top">
        {/* same soft colour as its card on the home page: */}
        <div className={`detail-banner thumb-${thumbColour(recipe.id)}`}>{recipe.imageUrl ? <img className="detail-image" src={recipe.imageUrl} alt={recipe.title} /> : recipe.title.charAt(0)}</div>
        <div className="detail-info">
          {label && <p className="eyebrow">{label}</p>}
          <h1>{recipe.title}</h1>
          {/* first letter of the author is used as the avatar until users have photos; */}
          <div className="author-row">
            <span className="avatar">{recipe.author.charAt(0)}</span>
            <span>by {recipe.author}</span>
          </div>
          {/* only recipes made on the New recipe page have a description: */}
          {recipe.description && <p>{recipe.description}</p>}

          {/* the three little boxes with time serves and difficulty: */}
          <dl className="stat-boxes">
            <div>
              <dt>Total time</dt>
              <dd>{recipe.time} mins</dd>
            </div>
            <div>
              <dt>Serves</dt>
              <dd>{recipe.servings ?? '-'}</dd>
            </div>
            <div>
              <dt>Difficulty</dt>
              <dd>{recipe.difficulty}</dd>
            </div>
          </dl>
          {/* save button moved under the stat boxes like the figma Favourite button; */}
          <div className="detail-actions">
             {!authLoading && (user ? <FavoriteButton key={`${user.id}-${recipe.id}`} id={recipe.id} /> : <Link className="btn" to="/login" state={{ from: `/recipes/${recipe.id}` }}>Log in to save this recipe</Link>)}
          </div>
        </div>
      </div>

      {/* ingredients and method side by side, stacks on mobile: */}
      <div className="detail-columns">
        {/* ingredients sit in a white card now; */}
        <div className="card ingredients-card">
          <h2>Ingredients</h2>
          <ul>
            {recipe.ingredients.map((item, index) => {
              const amount = [item.quantity, item.unit].filter(Boolean).join(' ')
              const name = item.name
              return (
                <li key={index}>
                  <strong>{amount}</strong>
                  <span>{name}</span>
                </li>
              )
            })}
          </ul>
        </div>
        <div>
          <h2>Method</h2>
          {/* each step is its own card with the number in a green circle: */}
          <ol className="method-steps">
            {recipe.instructions.map((step, index) => (
              <li key={index} className="card">
                <span className="step-number">{index + 1}</span>
                <p>{formatTemperature(step, oven)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
