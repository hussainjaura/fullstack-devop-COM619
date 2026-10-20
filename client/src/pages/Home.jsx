import { useState } from 'react'
import RecipeCard from '../components/RecipeCard.jsx'
import { getAllRecipes } from '../data/userRecipes.js'

// we are going to add the filter chips from the figma home page now;
// each chip has a check so the time one can look at the minutes instead of a tag;
// user recipes only have a category so that gets checked as well as the tags;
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
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState('All')
  const [sortBy, setSortBy] = useState('newest')

  const chip = filters.find((f) => f.label === activeFilter)
  const filteredRecipes = getAllRecipes().filter((recipe) =>
    recipe.title.toLowerCase().includes(search.toLowerCase()) && chip.matches(recipe)
  )

  // newest is the order they already come in so only quickest needs sorting;
  // slice first so the original list does not get changed;
  const shownRecipes = sortBy === 'quickest'
    ? filteredRecipes.slice().sort((a, b) => a.time - b.time)
    : filteredRecipes

  return (
    <section>
      {/* banner at the top of the home page: */}
      <div className="hero">
        <h1>Cook, share and save recipes</h1>
        <p>Home cooking from the Solent Spoon community.</p>
      </div>
      {/* latest recipes would be rendered from here: */}
      {/* heading on the left and sort box on the right like in figma; */}
      <div className="section-header">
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
