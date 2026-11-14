import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import RecipeList from '../components/RecipeList.jsx'
import { useAuth } from '../lib/auth.js'

// the filter chips from the figma home page:
// each chip is now a tag or a max time that gets sent to the recipes api:
const filters = [
  { label: 'All' },
  { label: 'Breakfast', tag: 'breakfast' },
  { label: 'Vegetarian', tag: 'vegetarian' },
  { label: 'Under 30 min', maxTime: 30 },
  { label: 'Baking', tag: 'baking' },
  { label: 'Curries', tag: 'curries' },
]

function Home() {
  // the search lives in the url as ?q= so the header search box can fill it in:
  const [params, setParams] = useSearchParams()
  const search = params.get('q') || ''
  // replace stops every letter you type being added to the back button history;
  const setSearch = (value) => setParams(value ? { q: value } : {}, { replace: true })
  // query is what actually gets sent to the api, it starts with whatever is in the url:
  const [query, setQuery] = useState(search.trim())
  const [activeFilter, setActiveFilter] = useState('All')
  const [sortBy, setSortBy] = useState('newest')
  const filter = filters.find((f) => f.label === activeFilter)
  const navigate = useNavigate()
  const { user, loading } = useAuth()

  // waits 300ms after you stop typing before searching so the api doesn't get a request for every letter:
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  return (
    <section>
      {/* banner at the top of the home page: */}
      {/* same words and two buttons as the figma hero, the photo box is on the right; */}
      {/* buttons not links so the recipe card tests still only count the cards: */}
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
      {/* heading on the left and sort box on the right like in figma; */}
      <div className="section-header" id="latest">
        <h2>Latest recipes</h2>
        <label className="sort-label">Sort by
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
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
        onChange={(e) => setSearch(e.target.value)}
      />
      {/* aria-pressed tells screen readers which chip is turned on; */}
      <div className="filter-chips">
        {filters.map((f) => (
          <button
            key={f.label}
            type="button"
            className={`chip ${activeFilter === f.label ? 'active' : ''}`}
            aria-pressed={activeFilter === f.label}
            onClick={() => setActiveFilter(f.label)}
          >
            {f.label}
          </button>
        ))}
      </div>
      {/* RecipeList does the fetching, loading message and paging now: */}
      {/* the key resets it back to page 1 when the search, chip or sort changes: */}
      <RecipeList
        key={JSON.stringify([query, activeFilter, sortBy])}
        endpoint="/recipes"
        query={query}
        tag={filter.tag}
        maxTime={filter.maxTime}
        sort={sortBy}
        emptyMessage={activeFilter === 'All' ? 'No recipes yet.' : `No ${activeFilter.toLowerCase()} recipes yet.`}
      />
    </section>
  )
}

export default Home
