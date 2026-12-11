import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import LikeButton from '../components/LikeButton.jsx'
import Comments from '../components/Comments.jsx'
import { thumbColour } from '../data/thumbColours.js'
import { getPreferences, formatTemperature } from '../data/preferences.js'
import { useApi } from '../lib/useApi.js'
import { useAuth } from '../lib/auth.js'
import { api, isRecipeSaved, forgetFavouriteIds } from '../lib/api.js'

// save button that talks to the favourites api, only logged in users get this one:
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
      // so the hearts on the home page cards are right when you go back:
      forgetFavouriteIds()
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <div>
    {error && <p role="alert">{error}</p>}
    <button className="btn" disabled={busy || saved === null} onClick={toggle}>{saved === null ? 'Checking favourites…' : saved ? 'Remove from favourites' : 'Add to favourites'}</button>
  </div>
}

// scales the number at the start of an amount so "200 g" for 4 becomes "100 g" for 2;
// it reads "1 1/2" and "1/2" as well now, before it only grabbed the first number so 1 1/2 doubled into 2 1/2;
// leaves amounts like "½" alone because they have no plain number;
function scaleAmount(amount, factor) {
  if (factor === 1) return amount
  return amount.replace(/^(\d+ \d+\/\d+|\d+\/\d+|\d+(\.\d+)?)/, (num) => {
    const [whole, frac] = num.includes(' ') ? num.split(' ') : ['0', num]
    const [top, bottom = 1] = frac.split('/').map(Number)
    const value = (Number(whole) + top / bottom) * factor
    return num.includes('/') ? toFraction(value) : String(Math.round(value * 100) / 100)
  })
}

// turns 2.5 back into "2 1/2", goes to the nearest 1/24 so halves thirds quarters and eighths all work;
function toFraction(value) {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a)
  const parts = Math.round(value * 24)
  const whole = Math.floor(parts / 24)
  const rest = parts % 24
  if (!rest) return String(whole)
  const d = gcd(rest, 24)
  return `${whole ? whole + ' ' : ''}${rest / d}/${24 / d}`
}

// the recipe comes from the api now instead of the placeholder data:
function RecipeDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { data, loading, error } = useApi(`/recipes/${encodeURIComponent(id)}`)
  // kept here so the "3 comments" pill at the top changes when a comment is posted;
  // starts as null so it doesnt say 0 comments while they load, the comments section sends the real number:
  const [commentCount, setCommentCount] = useState(null)
  // delete asks are you sure inside the bar instead of a browser popup:
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState(null)
  // null means nobody has pressed the stepper yet so it uses what the recipe serves:
  const [servings, setServings] = useState(null)

  if (loading) return <p role="status">Loading recipe…</p>
  if (error) return <p role="alert">{error.message}</p>

  const recipe = data.data
  // the api sends a category for imported recipes and tags for the rest so use whichever is there:
  // the private tag is just for hiding it so dont show it with the others:
  const label = recipe.recipeCategory || recipe.tags?.filter(tag => tag !== 'private').join(' · ')
  const isPrivate = recipe.tags?.includes('private')
  const { oven } = getPreferences()
  // servings stepper on the ingredients card starts at what the recipe serves;
  const startServings = recipe.servings || null
  const shownServings = servings ?? startServings
  // it's your recipe if the author id matches the logged in user:
  const isMine = Boolean(user && recipe.authorDetails?.id === user.id)

  // only runs after yes delete is pressed in the bar:
  async function handleDelete() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await api(`/recipes/${recipe.id}`, { method: 'DELETE' })
      navigate('/profile')
    } catch (failure) {
      setDeleteError(failure.message)
      setDeleting(false)
    }
  }

  return (
    <section className="recipe-detail">
      <Link to="/" className="back-link">← Back to recipes</Link>

      {/* green bar at the top from figma so you know it is your recipe; */}
      {/* it goes red while it asks if you are sure about deleting: */}
      {isMine && (
        <div className={`owner-bar ${confirmDelete ? 'confirming' : ''}`}>
          <span className="owner-label">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {confirmDelete ? <><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5v.01" /></> : <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.5 2.5L16 9.5" /></>}
            </svg>
            {confirmDelete ? 'Delete this recipe? This cannot be undone.' : isPrivate ? 'Your recipe · Private, only you can see it' : 'Your recipe'}
          </span>
          <div className="owner-actions">
            {confirmDelete ? (
              <>
                <button type="button" className="owner-btn" disabled={deleting} onClick={() => setConfirmDelete(false)}>Cancel</button>
                <button type="button" className="owner-btn danger solid" disabled={deleting} onClick={handleDelete}>{deleting ? 'Deleting…' : 'Yes, delete'}</button>
              </>
            ) : (
              <>
              {/* edit goes to the create page but filled in with this recipe: */}
              <Link to={`/recipes/${recipe.id}/edit`} className="owner-btn">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>
                Edit recipe
              </Link>
              <button type="button" className="owner-btn danger" onClick={() => setConfirmDelete(true)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
                Delete recipe
              </button>
              </>
            )}
          </div>
        </div>
      )}
      {deleteError && <p role="alert" className="form-error">{deleteError}</p>}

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
          {/* only some recipes have a description: */}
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
          {/* like, save and comments pills in a row under the stat boxes like figma; */}
          {/* guests get a log in link instead of the save button: */}
          <div className="detail-actions">
            <LikeButton recipe={recipe} />
            {!authLoading && (user ? <FavoriteButton key={`${user.id}-${recipe.id}`} id={recipe.id} /> : <Link className="btn" to="/login" state={{ from: `/recipes/${recipe.id}` }}>Log in to save this recipe</Link>)}
            <a href="#comments" className="btn btn-outline pill">{commentCount === null ? 'Comments' : `${commentCount} ${commentCount === 1 ? 'comment' : 'comments'}`}</a>
          </div>
        </div>
      </div>

      {/* ingredients and method side by side, stacks on mobile: */}
      <div className="detail-columns">
        {/* ingredients sit in a white card now; */}
        <div className="card ingredients-card">
          {/* heading on the left and the servings stepper on the right like figma; */}
          {/* recipes without a serves number can't be scaled so they don't get the stepper; */}
          <div className="ingredients-header">
            <h2>Ingredients</h2>
            {startServings && (
              <div className="servings-stepper">
                <button
                  type="button"
                  aria-label="Fewer servings"
                  disabled={shownServings <= 1}
                  onClick={() => setServings(shownServings - 1)}
                >
                  −
                </button>
                <span aria-live="polite">{shownServings} {shownServings === 1 ? 'serving' : 'servings'}</span>
                <button type="button" aria-label="More servings" onClick={() => setServings(shownServings + 1)}>+</button>
              </div>
            )}
          </div>
          <ul>
            {/* the api gives quantity, unit and name separately so the amount is just the first two joined: */}
            {recipe.ingredients.map((item, index) => {
              const amount = [item.quantity, item.unit].filter(Boolean).join(' ')
              return (
                <li key={index}>
                  <strong>{startServings ? scaleAmount(amount, shownServings / startServings) : amount}</strong>
                  <span>{item.name}</span>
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

      <Comments recipeId={recipe.id} onCountChange={setCommentCount} />
    </section>
  )
}

export default RecipeDetail
