import { useEffect, useState } from 'react'
import { useApi } from '../lib/useApi.js'
import { useAuth } from '../lib/auth.js'
import { FAVOURITES_CHANGED } from '../lib/api.js'
import RecipeCard from './RecipeCard.jsx'

function RecipeListContent({
  endpoint,
  query = '',
  tag,
  maxTime,
  sort = 'newest',
  emptyMessage = 'No recipes yet.',
}) {
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page, limit: 20 })

  if (query) params.set('q', query)
  if (tag) params.set('tag', tag)
  if (maxTime !== undefined) params.set('maxTime', maxTime)
  if (sort !== 'newest') params.set('sort', sort)

  // the favourites list only got fetched once before so it needed a reload so now it fetches again when a card changes:
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (endpoint !== '/me/favorites') return
    const refresh = () => setVersion(v => v + 1)
    window.addEventListener(FAVOURITES_CHANGED, refresh)
    return () => window.removeEventListener(FAVOURITES_CHANGED, refresh)
  }, [endpoint])

  const { data, loading, error } = useApi(`${endpoint}?${params}`, version)

  // removing the only favourite on the last page left you stuck on an empty page with no buttons so jump back to the last real page:
  const totalPages = data?.pagination.totalPages
  useEffect(() => {
    if (totalPages !== undefined && page > Math.max(totalPages, 1)) setPage(Math.max(totalPages, 1))
  }, [page, totalPages])

  if (loading) return <p className="list-state" role="status">Loading recipes…</p>
  if (error) return <p className="list-state list-state-error" role="alert">{error.message}</p>

  return (
    <>
      {data.data.length ? (
        <div className="recipe-grid">
          {data.data.map(recipe => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </div>
      ) : (
        <p className="list-state">
          {query ? `No recipes match "${query}".` : emptyMessage}
        </p>
      )}

      {data.pagination.totalPages > 1 && (
        <nav className="pagination" aria-label="Recipe pages">
          <button
            className="btn"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {page} of {data.pagination.totalPages}</span>
          <button
            className="btn"
            disabled={page >= data.pagination.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </>
  )
}

export default function RecipeList(props) {
  const { user, loading } = useAuth()

  if (loading) {
    return <p className="list-state" role="status">Checking your session…</p>
  }

  return (
    <RecipeListContent
      key={JSON.stringify([
        user?.id ?? 'guest',
        props.endpoint,
        props.query,
        props.tag,
        props.maxTime,
        props.sort,
      ])}
      {...props}
    />
  )
}