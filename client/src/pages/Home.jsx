import RecipeCard from '../components/RecipeCard.jsx'
import recipes from '../data/recipes.js'

function Home() {
  return (
    <section>
      <h1>Latest recipes</h1>
      <div className="recipe-grid">
        {recipes.map((recipe) => (
          <RecipeCard key={recipe.id} recipe={recipe} />
        ))}
      </div>
    </section>
  )
}

export default Home
