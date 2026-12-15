import recipes from './recipes.js'

// recipes the user makes on the "New recipe" page are kept in localStorage for now:
// this all gets replaced by GET/POST calls to the API when the backend is ready:
const STORAGE_KEY = 'userRecipes'

export function getUserRecipes() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []
  } catch {
    return []
  }
}

export function saveUserRecipe(recipe) {
  // Date.now() gives a number id so it works with the /recipes/:id route:
  const newRecipe = { ...recipe, id: Date.now() }
  const saved = [newRecipe, ...getUserRecipes()]
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  return newRecipe
}

// only recipes made on this browser can be deleted, the placeholder ones stay;
export function deleteUserRecipe(id) {
  const saved = getUserRecipes().filter((r) => r.id !== id)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
}

// newest user recipes first, then the placeholder ones:
export function getAllRecipes() {
  return [...getUserRecipes(), ...recipes]
}
