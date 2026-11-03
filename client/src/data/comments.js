// comments for each recipe kept in localStorage until the comments api is ready;
// they are saved under the recipe id so each recipe has its own list;
const STORAGE_KEY = 'comments'

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}
  } catch {
    return {}
  }
}

export function getComments(recipeId) {
  return readAll()[recipeId] || []
}

// newest comments go at the bottom like the figma list:
export function addComment(recipeId, author, text) {
  const all = readAll()
  const comment = { id: Date.now(), author, text, postedAt: new Date().toISOString() }
  all[recipeId] = [...(all[recipeId] || []), comment]
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  return all[recipeId]
}

export function deleteComment(recipeId, commentId) {
  const all = readAll()
  all[recipeId] = (all[recipeId] || []).filter((c) => c.id !== commentId)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  return all[recipeId]
}
