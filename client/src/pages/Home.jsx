import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import RecipeList from '../components/RecipeList.jsx'
import { useAuth } from '../lib/auth.js'

const filters = [
  { label: 'All' },
  { label: 'Breakfast', tag: 'breakfast' },
  { label: 'Vegetarian', tag: 'vegetarian' },
  { label: 'Under 30 min', maxTime: 30 },
  { label: 'Baking', tag: 'baking' },
  { label: 'Curries', tag: 'curries' },
]

export default function Home() {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState('All')
  const [sortBy, setSortBy] = useState('newest')
  const filter = filters.find(item => item.label === activeFilter)
  const navigate = useNavigate()
  const { user, loading } = useAuth()

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  return (
    <section>
      <div className="hero">
        <div>
          <h1>Find something good to cook tonight.</h1>
          <p>
            Browse recipes from home cooks. Create a free account to share your own,
            like the ones you love and keep a list of favourites.
          </p>
          <div className="hero-actions">
            {/* logged in users don't need the sign up button so they get New recipe instead; */}
            {!loading && (user ? (
              <button type="button" className="btn" onClick={() => navigate('/recipes/new')}>Share a recipe</button>
            ) : (
              <button type="button" className="btn" onClick={() => navigate('/signup')}>Create a free account</button>
            ))}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => document.getElementById('latest')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Start browsing
            </button>
          </div>
        </div>
        <div className="hero-photo" aria-hidden="true">Featured dish</div>
      </div>

      <div className="section-header" id="latest">
        <h2>Latest recipes</h2>
        <label className="sort-label">Sort by
          <select value={sortBy} onChange={event => setSortBy(event.target.value)}>
            <option value="newest">Newest</option>
            <option value="quickest">Quickest</option>
          </select>
        </label>
      </div>
      <input
        type="search"
        className="search-bar"
        aria-label="Search recipes"
        placeholder="Search recipes..."
        maxLength={200}
        value={search}
        onChange={event => setSearch(event.target.value)}
      />
      <div className="filter-chips">
        {filters.map(item => <button
          key={item.label}
          type="button"
          className={`chip ${activeFilter === item.label ? 'active' : ''}`}
          aria-pressed={activeFilter === item.label}
          onClick={() => setActiveFilter(item.label)}
        >{item.label}</button>)}
      </div>
      <RecipeList
        key={JSON.stringify([query, activeFilter, sortBy])}
        endpoint="/recipes" query={query} tag={filter.tag} maxTime={filter.maxTime} sort={sortBy}
        emptyMessage={activeFilter === 'All' ? 'No recipes yet.' : `No ${activeFilter.toLowerCase()} recipes yet.`}
      />
    </section>
  )
}
