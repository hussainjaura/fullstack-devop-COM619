import { Link, useParams } from 'react-router-dom'
import FavouriteButton from '../components/FavouriteButton.jsx'
import { getAllRecipes } from '../data/userRecipes.js'
import { getPreferences, formatTemperature } from '../data/preferences.js'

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
        <div className="detail-banner">{recipe.title.charAt(0)}</div>
        <div className="detail-info">
          {label && <p className="eyebrow">{label}</p>}
          <h1>{recipe.title}</h1>
          {/* first letter of the author is used as the avatar until users have photos; */}
          <div className="author-row">
            <span className="avatar">{recipe.author.charAt(0)}</span>
            <span>by {recipe.author}</span>
            {/* save button sits on the right of the author like the figma one; */}
            <FavouriteButton recipeId={recipe.id} />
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
        </div>
      </div>

      {/* ingredients and method side by side, stacks on mobile: */}
      <div className="detail-columns">
        {/* ingredients sit in a white card now; */}
        <div className="card ingredients-card">
          <h2>Ingredients</h2>
          <ul>
            {recipe.ingredients.map((item) => (
              <li key={item}>{item}</li>
            ))}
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
