import { Link, useParams } from 'react-router-dom'
import FavouriteButton from '../components/FavouriteButton.jsx'
import { thumbColour } from '../data/thumbColours.js'
import { getAllRecipes } from '../data/userRecipes.js'
import { getPreferences, formatTemperature } from '../data/preferences.js'

// splits "200g spaghetti" into "200g" and "spaghetti" so the amount gets its own bold column like figma;
// anything without a number at the start just has an empty amount:
function splitIngredient(item) {
  const match = item.match(/^([\d½¼¾/.]+\s?(?:g|kg|ml|L|tsp|tbsp|cups?|cloves?)?)\s+(.+)$/)
  return match ? [match[1], match[2]] : ['', item]
}

// this needs doing: fetch recipe from the API instead of placeholder data:
// when the backend is done
function RecipeDetail() {
  const { id } = useParams()
  const recipe = getAllRecipes().find((r) => r.id === Number(id))

  if (!recipe) return <p>Recipe not found.</p>

  // we are going to make the recipe page look like the figma one now;
  // user recipes have a category and the placeholder ones have tags so use whichever is there;
  const label = recipe.category || recipe.tags?.join(' · ')
  const { oven } = getPreferences()

  return (
    <section className="recipe-detail">
      <Link to="/" className="back-link">← Back to recipes</Link>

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
          {/* save button moved under the stat boxes like the figma Favourite button; */}
          <div className="detail-actions">
            <FavouriteButton recipeId={recipe.id} />
          </div>
        </div>
      </div>

      {/* ingredients and method side by side, stacks on mobile: */}
      <div className="detail-columns">
        {/* ingredients sit in a white card now; */}
        <div className="card ingredients-card">
          <h2>Ingredients</h2>
          <ul>
            {recipe.ingredients.map((item) => {
              const [amount, name] = splitIngredient(item)
              return (
                <li key={item}>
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
            {recipe.steps.map((step, index) => (
              <li key={step} className="card">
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

export default RecipeDetail
