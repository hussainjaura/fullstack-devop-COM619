import { useState } from 'react'
import { Link } from 'react-router-dom'
import { thumbColour } from '../data/thumbColours.js'
import { isLiked, toggleLike } from '../data/likes.js'

function RecipeCard({ recipe }) {
  const colour = thumbColour(recipe.id)
  const [liked, setLiked] = useState(() => isLiked(recipe.id))

  function handleLike() {
    setLiked(toggleLike(recipe.id))
  }
  return (
    <div className="recipe-card">
      <Link to={`/recipes/${recipe.id}`}>
        <div className={`recipe-image thumb-${colour}`}>
        {recipe.imageUrl ? (
    <img src={recipe.imageUrl} alt="" loading="lazy" />
    ) : (
  recipe.title.charAt(0)
    )}
        </div>
        <div className="recipe-body">
          <h3>{recipe.title}</h3>
          <p className="author">by {recipe.author}</p>
          <p className="meta">
            {recipe.time} mins · {recipe.difficulty}
          </p>
        </div>
      </Link>

      <button
        type="button"
        onClick={handleLike}
        aria-pressed={liked}
        aria-label={`Like ${recipe.title}`}
      >
        <span aria-hidden="true">{liked ? '♥' : '♡'}</span> Like
      </button>
    </div>
  )
}

export default RecipeCard
