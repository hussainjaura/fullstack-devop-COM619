import { useState } from 'react'
import RecipeCard from '../components/RecipeCard.jsx'
import { getAllRecipes } from '../data/userRecipes.js'

function Home() {
  // search box filters the recipes by title as you type:
  // this can become a search query to the API once the backend is done:
  const [search, setSearch] = useState('')

  const filteredRecipes = getAllRecipes().filter((recipe) =>
    recipe.title.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <section>
      {/* banner at the top of the home page: */}
      <div className="hero">
        <h1>Cook, share and save recipes</h1>
        <p>Home cooking from the Solent Spoon community.</p>
      </div>
      {/* latest recipes would be rendered from here: */}
      <h2>Latest recipes</h2>
      <input
        type="search"
        className="search-bar"
        placeholder="Search recipes..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {/* search would filter the recipes now: */}
      {filteredRecipes.length === 0 ? (
        <p className="meta">No recipes match "{search}".</p>
      ) : (
        <div className="recipe-grid">
          {filteredRecipes.map((recipe) => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </div>
      )}
    </section>
  )
}

export default Home
