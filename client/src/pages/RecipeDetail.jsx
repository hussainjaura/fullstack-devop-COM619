import { Link, useParams } from 'react-router-dom'
import { getAllRecipes } from '../data/userRecipes.js'

// this needs doing: fetch recipe from the API instead of placeholder data:
// when the backend is done
function RecipeDetail() {
  const { id } = useParams()
  const recipe = getAllRecipes().find((r) => r.id === Number(id))

  if (!recipe) return <p>Recipe not found.</p>

  return (
    <section className="recipe-detail">
      <Link to="/" className="back-link">← Back to recipes</Link>
      <div className="detail-banner">{recipe.title.charAt(0)}</div>
      <h1>{recipe.title}</h1>
      <p className="meta">{recipe.time} mins · {recipe.difficulty} · by {recipe.author}</p>
      {/* only recipes made on the New recipe page have a description: */}
      {recipe.description && <p>{recipe.description}</p>}

      {/* ingredients and method side by side, stacks on mobile: */}
      <div className="detail-columns">
        <div>
          <h2>Ingredients</h2>
          <ul>
            {recipe.ingredients.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <h2>Method</h2>
          <ol>
            {recipe.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

export default RecipeDetail
