import { useState } from 'react'
import { useApi } from '../lib/useApi.js'
import RecipeCard from './RecipeCard.jsx'
import { useAuth } from '../lib/auth.js'


function RecipeListContent({ endpoint, query = '' }) {
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page, limit: 20 })
  if (query) params.set('q', query)
  const { data, loading, error } = useApi(`${endpoint}?${params}`)
  if (loading) return <p role="status">Loading recipes…</p>
  if (error) return <p role="alert">{error.message}</p>
  return <>
    {data.data.length ? <div className="recipe-grid">{data.data.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} />)}</div> : <p className="meta">{query ? `No recipes match "${query}".` : 'No recipes yet.'}</p>}
    {data.pagination.totalPages > 1 && <nav className="pagination" aria-label="Recipe pages">
      <button className="btn" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page} of {data.pagination.totalPages}</span>
      <button className="btn" disabled={page >= data.pagination.totalPages} onClick={() => setPage(page + 1)}>Next</button>
    </nav>}
  </>
}
export default function RecipeList({ endpoint, query = '' }) {
  const { user, loading } = useAuth()

  if (loading) {
    return <p role="status">Checking your session…</p>
  }

  return (
    <RecipeListContent
      key={user?.id ?? 'guest'}
      endpoint={endpoint}
      query={query}
    />
  )
}
