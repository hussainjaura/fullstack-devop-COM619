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
