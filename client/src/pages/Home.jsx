import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import RecipeList from '../components/RecipeList.jsx'
import { useAuth } from '../lib/auth.js'

export default function Home() {
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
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
      <RecipeList key={query} endpoint="/recipes" query={query} />
    </section>
  )
}
