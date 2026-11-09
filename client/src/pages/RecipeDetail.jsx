import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import FavouriteButton from '../components/FavouriteButton.jsx'
import LikeButton from '../components/LikeButton.jsx'
import Comments from '../components/Comments.jsx'
import { thumbColour } from '../data/thumbColours.js'
import { getAllRecipes, deleteUserRecipe } from '../data/userRecipes.js'
import { getComments } from '../data/comments.js'
import { getPreferences, formatTemperature } from '../data/preferences.js'

// splits "200g spaghetti" into "200g" and "spaghetti" so the amount gets its own bold column like figma;
// anything without a number at the start just has an empty amount:
function splitIngredient(item) {
  const match = item.match(/^([\d½¼¾/.]+\s?(?:g|kg|ml|L|tsp|tbsp|cups?|cloves?)?)\s+(.+)$/)
  return match ? [match[1], match[2]] : ['', item]
}

// scales the number at the start of an amount so "200g" for 4 becomes "100g" for 2;
// rounds to one decimal place and leaves amounts like "½" alone because they have no plain number;
function scaleAmount(amount, factor) {
  return amount.replace(/^\d+(\.\d+)?/, (num) => String(Math.round(Number(num) * factor * 10) / 10))
}

// this needs doing: fetch recipe from the API instead of placeholder data:
// when the backend is done
function RecipeDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const recipe = getAllRecipes().find((r) => r.id === Number(id))
  // kept here so the "3 comments" pill at the top changes when a comment is posted;
  const [commentCount, setCommentCount] = useState(() => getComments(Number(id)).length)
  // servings stepper on the ingredients card starts at what the recipe serves;
  const startServings = recipe?.serves || null
  const [servings, setServings] = useState(startServings)

  if (!recipe) return <p>Recipe not found.</p>

  // we are going to make the recipe page look like the figma one now;
  // user recipes have a category and the placeholder ones have tags so use whichever is there;
  const label = recipe.category || recipe.tags?.join(' · ')
  const { oven } = getPreferences()
  // only recipes made on the New recipe page have a visibility so those are "your" recipes;
  const isMine = Boolean(recipe.visibility)

  function handleDelete() {
    // asks first because it can't be undone;
    if (!window.confirm('Delete this recipe? This cannot be undone.')) return
    deleteUserRecipe(recipe.id)
    navigate('/profile')
  }

  return (
    <section className="recipe-detail">
      <Link to="/" className="back-link">← Back to recipes</Link>

      {/* green bar at the top from figma so you know it is your recipe and who can see it; */}
      {isMine && (
        <div className="owner-bar">
          <span>Your recipe · {recipe.visibility === 'private' ? 'Private' : 'Public'}</span>
          <button type="button" className="btn btn-danger btn-small" onClick={handleDelete}>Delete</button>
        </div>
      )}

      {/* photo on the left and the title and info on the right like in figma: */}
      <div className="detail-top">
        {/* same soft colour as its card on the home page: */}
        <div className={`detail-banner thumb-${thumbColour(recipe.id)}`}>{recipe.title.charAt(0)}</div>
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
              <dd>{recipe.serves || '-'}</dd>
            </div>
            <div>
              <dt>Difficulty</dt>
              <dd>{recipe.difficulty}</dd>
            </div>
          </dl>
          {/* like, save and comments pills in a row under the stat boxes like figma; */}
          <div className="detail-actions">
            <LikeButton recipe={recipe} />
            <FavouriteButton recipeId={recipe.id} />
            <a href="#comments" className="btn btn-outline pill">{commentCount} {commentCount === 1 ? 'comment' : 'comments'}</a>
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
                  disabled={servings <= 1}
                  onClick={() => setServings(servings - 1)}
                >
                  −
                </button>
                <span aria-live="polite">{servings} {servings === 1 ? 'serving' : 'servings'}</span>
                <button type="button" aria-label="More servings" onClick={() => setServings(servings + 1)}>+</button>
              </div>
            )}
          </div>
          <ul>
            {recipe.ingredients.map((item) => {
              const [amount, name] = splitIngredient(item)
              return (
                <li key={item}>
                  <strong>{startServings ? scaleAmount(amount, servings / startServings) : amount}</strong>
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
            {recipe.steps.map((step, index) => (
              <li key={step} className="card">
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
