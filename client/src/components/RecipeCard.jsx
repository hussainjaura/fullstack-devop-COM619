import { Link } from 'react-router-dom'

function RecipeCard({ recipe }) {
  // recipe card that used props to display id title etc:
  return (
    <Link to={`/recipes/${recipe.id}`} className="recipe-card">
      <div className="recipe-image">{recipe.imageUrl ? <img src={recipe.imageUrl} alt="" loading="lazy" /> : recipe.title.charAt(0)}</div>
      <div className="recipe-body">
        <h3>{recipe.title}</h3>
        <p className="meta">{recipe.time} mins · {recipe.difficulty}</p>
        <p className="author">by {recipe.author}</p>
      </div>
    </Link>
  )
}

export default RecipeCard
