import { Link } from 'react-router-dom'
import { thumbColour } from '../data/thumbColours.js'
import { likeCount } from '../data/likes.js'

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
        {/* time on the left and the red heart with the likes on the right like the figma cards: */}
        <div className="card-footer">
          <p className="meta">{recipe.time} mins · {recipe.difficulty}</p>
          <span className="likes" aria-label={`${likeCount(recipe)} likes`}>♥ {likeCount(recipe)}</span>
        </div>
      </div>
    </Link>
  )
}

export default RecipeCard
