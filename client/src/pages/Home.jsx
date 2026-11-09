import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import RecipeCard from '../components/RecipeCard.jsx'
import { getAllRecipes } from '../data/userRecipes.js'
import { getCurrentUser } from '../data/auth.js'

// we are going to add the filter chips from the figma home page now;
// each chip has a check so the time one can look at the minutes instead of a tag;
// user recipes only have a category so that gets checked as well as the tags:
const filters = [
  { label: 'All', matches: () => true },
  { label: 'Breakfast', matches: (r) => r.category === 'Breakfast' || r.tags?.includes('Breakfast') },
  { label: 'Vegetarian', matches: (r) => r.tags?.includes('Vegetarian') },
  { label: 'Under 30 min', matches: (r) => r.time > 0 && r.time <= 30 },
  { label: 'Baking', matches: (r) => r.category === 'Dessert' || r.tags?.includes('Baking') },
  { label: 'Curries', matches: (r) => r.tags?.includes('Curries') },
]

function Home() {
  // search box filters the recipes by title as you type:
  // this can become a search query to the API once the backend is done:
  // the search lives in the url as ?q= now so the header search box can fill it in:
  const [params, setParams] = useSearchParams()
  const search = params.get('q') || ''
  // replace stops every letter you type being added to the back button history;
  const setSearch = (value) => setParams(value ? { q: value } : {}, { replace: true })
  const [activeFilter, setActiveFilter] = useState('All')
  const [sortBy, setSortBy] = useState('newest')
  const navigate = useNavigate()
  const user = getCurrentUser()

  const chip = filters.find((f) => f.label === activeFilter)
  // looks at the title, the cook and the ingredients like the figma search box says:
  const term = search.toLowerCase()
  const matchesSearch = (recipe) =>
    recipe.title.toLowerCase().includes(term) ||
    recipe.author.toLowerCase().includes(term) ||
    recipe.ingredients.some((item) => item.toLowerCase().includes(term))
  const filteredRecipes = getAllRecipes().filter((recipe) => matchesSearch(recipe) && chip.matches(recipe))

  // newest is the order they already come in so only quickest needs sorting:
  // slice first so the original list does not get changed:
  const shownRecipes = sortBy === 'quickest'
    ? filteredRecipes.slice().sort((a, b) => a.time - b.time)
    : filteredRecipes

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
            {user ? (
              <button type="button" className="btn" onClick={() => navigate('/recipes/new')}>Share a recipe</button>
            ) : (
              <button type="button" className="btn" onClick={() => navigate('/signup')}>Create a free account</button>
            )}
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
      {/* latest recipes would be rendered from here: */}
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
        placeholder="Search recipes..."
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
      {/* search would filter the recipes now: */}
      {/* a chip can be empty with nothing typed so it needs its own message; */}
      {shownRecipes.length === 0 ? (
        <p className="meta">
          {search ? `No recipes match "${search}".` : `No ${activeFilter.toLowerCase()} recipes yet.`}
        </p>
      ) : (
        <div className="recipe-grid">
          {shownRecipes.map((recipe) => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </div>
      )}
    </section>
  )
}

export default Home
