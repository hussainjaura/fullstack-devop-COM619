import { useParams } from 'react-router-dom'
import recipes from '../data/recipes.js'

// this needs doing: fetch recipe from the API instead of placeholder data:
// when the backend is done
function RecipeDetail() {
  const { id } = useParams()
  const recipe = recipes.find((r) => r.id === Number(id))

  if (!recipe) return <p>Recipe not found.</p>

  return (
    <section>
      <h1>{recipe.title}</h1>
      <p className="meta">{recipe.time} mins · {recipe.difficulty} · by {recipe.author}</p>
      <p>Ingredients and method coming soon.</p>
    </section>
  )
}

export default RecipeDetail
