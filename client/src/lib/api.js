export const SESSION_EXPIRED = 'recipe-session-expired'

/** Send same-origin requests through Vite's /api proxy, retaining the session cookie. */
export async function api(path, { body, ...options } = {}) {
  let response
  try {
    response = await fetch(`/api${path}`, {
      ...options, credentials: 'same-origin',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...options.headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Unable to reach the server. Please try again.')
  }
  if (response.status === 204) return null
  const result = await response.json().catch(() => null)
  if (!response.ok || result === null) {
    if (response.status === 401 && path !== '/auth/login' && path !== '/auth/register' && !options.signal?.aborted) {
      window.dispatchEvent(new Event(SESSION_EXPIRED))
    }
    const error = new Error(result?.error?.message || 'The server could not complete your request. Please try again.')
    error.status = response.status
    throw error
  }
  return result
}

// api() only sends json so the profile picture has its own upload, the body is just the image:
export async function uploadAvatar(file) {
  let response
  try {
    response = await fetch('/api/me/avatar', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': file.type }, body: file })
  } catch {
    throw new Error('Unable to reach the server. Please try again.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || result === null) throw new Error(result?.error?.message || 'Your picture could not be uploaded. Please try again.')
  return result
}

// shrinks the picture to 256px in the browser first so big phone photos upload quick and fit the 2 MB limit:
// if the browser cant do it (or in the tests) it just sends the original:
export async function shrinkImage(file, size = 256) {
  if (!window.createImageBitmap) return file
  try {
    const bitmap = await createImageBitmap(file)
    // crops the middle square so faces stay in the circle:
    const side = Math.min(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return blob || file
  } catch {
    return file
  }
}

export async function isRecipeSaved(id, signal) {
  // Saved recipes are paginated; an item may not be in the first page.
  let page = 1
  let result
  do {
    result = await api(`/me/favorites?limit=100&page=${page}`, { signal })
    if (result.data.some(recipe => String(recipe.id) === String(id))) return true
    page++
  } while (page <= result.pagination.totalPages)
  return false
}

// keeps the ids of the recipes you favourited so every card on the home page doesnt ask the api again:
// it is saved with the user id so if someone else logs in it loads theirs instead:
let favourites = { userId: null, ids: null }

export function getFavouriteIds(userId) {
  if (favourites.userId !== userId || !favourites.ids) {
    favourites = { userId, ids: loadFavouriteIds() }
    // if it fails forget it so the next card can try again:
    favourites.ids.catch(() => { favourites = { userId: null, ids: null } })
  }
  return favourites.ids
}

// goes through every page of /me/favorites and puts the ids in a Set:
async function loadFavouriteIds() {
  const ids = new Set()
  let page = 1
  let result
  do {
    result = await api(`/me/favorites?limit=100&page=${page}`)
    result.data.forEach(recipe => ids.add(String(recipe.id)))
    page++
  } while (page <= result.pagination.totalPages)
  return ids
}

// the recipe page calls this after its button is pressed so the cards load the new list:
export function forgetFavouriteIds() {
  favourites = { userId: null, ids: null }
}

// cards fire this after a favourite changes so the profile list and the other cards update without a reload:
export const FAVOURITES_CHANGED = 'favourites-changed'
