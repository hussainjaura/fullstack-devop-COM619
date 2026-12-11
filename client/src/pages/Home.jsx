import { useEffect, useRef, useState } from 'react'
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
  const urlSearch = params.get('q') || ''
  // the box keeps its own text now, reading it back from the url was too slow and ate letters:
  const [search, setSearch] = useState(urlSearch)
  // remembers what we last put in the url so only the header search changes the box:
  const lastWritten = useRef(urlSearch)
  // query is what actually gets sent to the api, it starts with whatever is in the url:
  const [query, setQuery] = useState(urlSearch.trim())
  const [activeFilter, setActiveFilter] = useState('All')
  const [sortBy, setSortBy] = useState('newest')
  const filter = filters.find((f) => f.label === activeFilter)
  const navigate = useNavigate()
  const { user, loading } = useAuth()

  // waits 300ms after you stop typing before searching so the api doesn't get a request for every letter:
  // the url gets updated here too, replace stops every search being added to the back button history:
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim())
      lastWritten.current = search
      setParams(search ? { q: search } : {}, { replace: true })
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  // someone searched from the header so the url changed, copy it into the box:
  useEffect(() => {
    if (urlSearch !== lastWritten.current) {
      lastWritten.current = urlSearch
      setSearch(urlSearch)
    }
  }, [urlSearch])

  // jumps down to the recipes, without the smooth scroll if the user has asked for less motion:
  function startBrowsing() {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.getElementById('latest')?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' })
  }

  return (
    <section>
      {/* banner at the top of the home page: */}
      {/* same words and two buttons as the figma hero, the photo box is on the right; */}
      {/* buttons not links so the recipe card tests still only count the cards: */}
      <div className="hero">
        <div className="hero-text">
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
            <button type="button" className="btn btn-ghost" onClick={startBrowsing}>
              Start browsing
            </button>
          </div>
        </div>
        {/* decorative drawing of a tablespoon resting beside a plate, in the brand colours: */}
        <svg className="hero-art" viewBox="0 0 320 260" aria-hidden="true" focusable="false">
          <defs>
            {/* one solid spoon shape drawn upright: rounded bowl at the top, narrow neck, wider rounded grip */}
            <path
              id="hero-spoon"
              d="M0-32C14-32 23-16 23 2c0 16-10 28-19 32l-.5 36C4 88 12 108 12 140c0 28-5 38-12 38s-12-10-12-38c0-32 7.5-52 8-70L-4 34c-9-4-19-16-19-32 0-18 9-34 23-34z"
            />
          </defs>
          <circle cx="122" cy="130" r="100" className="hero-art-plate" />
          <circle cx="122" cy="130" r="70" className="hero-art-rim" />
          {/* a nest of pasta: cream base, a twirl of saffron strands, toppings grouped to one side */}
          <ellipse cx="122" cy="130" rx="54" ry="50" className="hero-art-pasta" />
          <path
            d="M116 130a6 6 0 1 1 12 0a12 12 0 1 1-24 0a18 18 0 1 1 36 0a24 24 0 1 1-48 0M74 124a50 44 0 0 1 64-36M80 152a48 40 0 0 0 70 18M166 112a50 46 0 0 1-2 44"
            className="hero-art-strands"
          />
          <path d="M0-11C7-6 7 6 0 11-7 6-7-6 0-11z" transform="translate(132 96) rotate(-25)" className="hero-art-basil" />
          <path d="M0-11C7-6 7 6 0 11-7 6-7-6 0-11z" transform="translate(162 104) rotate(55)" className="hero-art-basil" />
          <circle cx="146" cy="104" r="7.5" className="hero-art-tomato" />
          <circle cx="156" cy="122" r="6.5" className="hero-art-tomato" />
          <circle cx="94" cy="154" r="5.5" className="hero-art-tomato" />
          <g transform="translate(266 60) rotate(10)">
            <use href="#hero-spoon" transform="translate(4 5)" className="hero-art-spoon-shadow" />
            <use href="#hero-spoon" className="hero-art-spoon" />
            <ellipse cx="0" cy="0" rx="16" ry="23" className="hero-art-spoon-hollow" />
            <ellipse cx="-6" cy="-6" rx="5" ry="10" className="hero-art-spoon-shine" />
          </g>
        </svg>
      </div>

      <div className="browse" id="latest">
        <h2>Latest recipes</h2>
        <div className="browse-toolbar">
          <div className="search-field">
            <svg className="search-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <circle cx="9" cy="9" r="6" />
              <path d="m13.5 13.5 4 4" />
            </svg>
            <input
              type="search"
              className="search-bar"
              aria-label="Search recipes"
              placeholder="Search recipes..."
              maxLength={200}
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>
          <label className="sort-label">Sort by
            <select value={sortBy} onChange={event => setSortBy(event.target.value)}>
              <option value="newest">Newest</option>
              <option value="quickest">Quickest</option>
            </select>
          </label>
        </div>
        {/* on phones this row scrolls sideways, tabbing to a chip scrolls it into view: */}
        <div className="filter-chips" role="group" aria-label="Filter recipes">
          {filters.map(item => <button
            key={item.label}
            type="button"
            className={`chip ${activeFilter === item.label ? 'active' : ''}`}
            aria-pressed={activeFilter === item.label}
            onClick={() => setActiveFilter(item.label)}
          >{item.label}</button>)}
        </div>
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
