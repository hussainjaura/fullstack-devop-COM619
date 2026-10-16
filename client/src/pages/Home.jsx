import { useEffect, useState } from 'react'
import RecipeList from '../components/RecipeList.jsx'

export default function Home() {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])
  return <section>
    <h1>Latest recipes</h1>
    <input type="search" className="search-bar" aria-label="Search recipes" placeholder="Search recipes..."
      maxLength={200} value={search} onChange={event => setSearch(event.target.value)} />
    <RecipeList key={query} endpoint="/recipes" query={query} />
  </section>
}
