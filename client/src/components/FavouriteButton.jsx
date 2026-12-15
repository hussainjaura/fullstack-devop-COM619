import { useState } from 'react'
import { isFavourite, toggleFavourite } from '../data/favourites.js'

// heart button on the recipe page to save it to your favourites;
// the saved ones show in the Favourites tab on the profile page:
function FavouriteButton({ recipeId }) {
  const [saved, setSaved] = useState(() => isFavourite(recipeId))

  return (
    <button
      type="button"
      className={`btn btn-outline favourite-btn ${saved ? 'saved' : ''}`}
      aria-pressed={saved}
      onClick={() => setSaved(toggleFavourite(recipeId))}
    >
      {saved ? '♥ Favourited' : '♡ Favourite'}
    </button>
  )
}

export default FavouriteButton
