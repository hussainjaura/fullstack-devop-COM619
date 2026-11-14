// the recipes this browser has liked, kept in localStorage like the favourites;
// this becomes the likes endpoint on the API when the backend is ready;
const STORAGE_KEY = 'likes'

export function getLikedIds() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []
  } catch {
    return []
  }
}

export function isLiked(id) {
  return getLikedIds().includes(id)
}

// adds or removes the like and returns the new state, same idea as toggleFavourite:
export function toggleLike(id) {
  const ids = getLikedIds()
  const liked = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
  localStorage.setItem(STORAGE_KEY, JSON.stringify(liked))
  return liked.includes(id)
}

// the starting count plus one if you have liked it, user recipes start at 0:
export function likeCount(recipe) {
  // recipes from the api already have the real count so just use that:
  if (recipe.likeCount !== undefined) return recipe.likeCount
  return (recipe.likes || 0) + (isLiked(recipe.id) ? 1 : 0)
}
