import { Link } from 'react-router-dom'
import { thumbColour } from '../data/thumbColours.js'

function RecipeCard({ recipe }) {
  // recipe card that used props to display id title etc:
  const colour = thumbColour(recipe.id)
  return (
    <Link to={`/recipes/${recipe.id}`} className="recipe-card">
      <div className={`recipe-image thumb-${colour}`}>
        {recipe.imageUrl ? <img src={recipe.imageUrl} alt="" loading="lazy" /> : recipe.title.charAt(0)}
      </div>
      <div className="recipe-body">
        <h3>{recipe.title}</h3>
        {/* author goes above the time like the figma cards: */}
        <p className="author">by {recipe.author}</p>
        <p className="meta">{recipe.time} mins · {recipe.difficulty}</p>
      </div>
    </Link>
  )
}

export default RecipeCard
