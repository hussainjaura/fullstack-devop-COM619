// favourites are just a list of recipe ids in localStorage for now:
// this becomes the favourites endpoint on the API when the backend is ready:
const STORAGE_KEY = 'favourites'

export function getFavouriteIds() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []
  } catch {
    return []
  }
}

export function isFavourite(id) {
  return getFavouriteIds().includes(id)
}

// adds the id if it is not saved yet, removes it if it is, and returns the new state:
export function toggleFavourite(id) {
  const ids = getFavouriteIds()
  const saved = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  return saved.includes(id)
}

export function clearFavourites() {
  localStorage.removeItem(STORAGE_KEY)
}
