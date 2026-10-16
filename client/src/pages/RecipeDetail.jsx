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

export default function RecipeDetail() {
  const { id } = useParams()
  const { user, loading: authLoading } = useAuth()
  const { data, loading, error } = useApi(`/recipes/${encodeURIComponent(id)}`)
  if (loading) return <p role="status">Loading recipe…</p>
  if (error) return <p role="alert">{error.message}</p>
  const recipe = data.data
  return <section>
    <h1>{recipe.title}</h1>
    <p className="meta">{recipe.time} mins · {recipe.difficulty} · by {recipe.author}</p>
    {recipe.imageUrl && <img className="detail-image" src={recipe.imageUrl} alt={recipe.title} />}
    <p>{recipe.description}</p>
    <p>Prep: {recipe.prepMinutes} mins · Cook: {recipe.cookMinutes} mins · Serves {recipe.servings}</p>
    {!authLoading && (user ? <FavoriteButton key={`${user.id}-${recipe.id}`} id={recipe.id} /> : <Link className="btn" to="/login" state={{ from: `/recipes/${recipe.id}` }}>Log in to save this recipe</Link>)}
    <h2>Ingredients</h2>
    <ul>{recipe.ingredients.map((item, index) => <li key={index}>{[item.quantity, item.unit, item.name].filter(Boolean).join(' ')}</li>)}</ul>
    <h2>Method</h2>
    <ol>{recipe.instructions.map((step, index) => <li key={index}>{step}</li>)}</ol>
    {!!recipe.tags.length && <p className="meta">Tags: {recipe.tags.join(', ')}</p>}
  </section>
}
