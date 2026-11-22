import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { saveUserRecipe } from '../data/userRecipes.js'
import { getPreferences } from '../data/preferences.js'
import { useAuth } from '../lib/auth.js'

const units = ['', 'g', 'kg', 'ml', 'L', 'tsp', 'tbsp', 'cup', 'pinch', 'tin', 'clove']
const categories = ['Breakfast', 'Lunch', 'Dinner', 'Dessert', 'Snack', 'Drink']

// each ingredient and step row needs its own id so React keeps the right row when one is removed:
let nextRowId = 1
const newIngredient = () => ({ rowId: nextRowId++, qty: '', unit: '', name: '' })
const newStep = () => ({ rowId: nextRowId++, text: '' })

// page for making your own recipe:
// the author is the logged in user's name now, guests still show as "You":
function CreateRecipe() {
  const navigate = useNavigate()
  const { user, loading, error: authError } = useAuth()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [time, setTime] = useState('')
  const [serves, setServes] = useState('')
  const [difficulty, setDifficulty] = useState('Easy')
  const [category, setCategory] = useState('Dinner')
  const [photos, setPhotos] = useState([])
  const [ingredients, setIngredients] = useState([newIngredient()])
  const [steps, setSteps] = useState([newStep()])
  // starts on whatever is picked in the profile preferences:
  const [visibility, setVisibility] = useState(() => (getPreferences().privateByDefault ? 'private' : 'public'))
  const [error, setError] = useState('')

  if (loading) return <p role="status">Checking your session…</p>
  if (authError) return <p role="alert">{authError}</p>
  if (!user) return <p role="alert">401 — Sign in to create a recipe.</p>

  // previews use URL.createObjectURL so the images show before anything is uploaded:
  function handlePhotos(e) {
    const files = Array.from(e.target.files)
    setPhotos(files.map((file) => ({ name: file.name, url: URL.createObjectURL(file) })))
  }

  function updateIngredient(rowId, field, value) {
    setIngredients(ingredients.map((row) => (row.rowId === rowId ? { ...row, [field]: value } : row)))
  }

  function updateStep(rowId, value) {
    setSteps(steps.map((row) => (row.rowId === rowId ? { ...row, text: value } : row)))
  }

  function handleSubmit(e) {
    e.preventDefault()

    // blank rows are ignored so they don't count towards the validation:
    const filledIngredients = ingredients.filter((row) => row.name.trim())
    const filledSteps = steps.filter((row) => row.text.trim())

    if (!title.trim() || filledIngredients.length === 0 || filledSteps.length === 0) {
      setError('Please add a title, at least one ingredient and at least one step.')
      return
    }

    // same recipe but in the shape the api would want to see:
    const body = { title: title.trim(), description: description.trim(), prepMinutes: 0, cookMinutes: Number(time) || 0,
      servings: Number(serves) || 1, difficulty: difficulty.toLowerCase(), tags: [category.toLowerCase()],
      ingredients: filledIngredients.map((row) => ({ quantity: row.qty.trim() || 'some', unit: row.unit, name: row.name.trim() })),
      instructions: filledSteps.map((row) => row.text.trim()) }

    // saved in the same shape as the placeholder recipes so the cards and detail page just work:
    // this becomes a POST to the recipes API (with the photos uploaded) once the backend is done:
    const recipe = saveUserRecipe({
      title: title.trim(),
      description: description.trim(),
      time: Number(time) || 0,
      serves: Number(serves) || null,
      difficulty,
      category,
      visibility,
      // the name comes from the logged in api user now, guests can't get this far anyway:
      author: user.name,
      ingredients: filledIngredients.map((row) =>
        [row.qty, row.unit, row.name.trim()].filter(Boolean).join(' ')
      ),
      steps: filledSteps.map((row) => row.text.trim()),
    })

    navigate(`/recipes/${recipe.id}`)
  }

  return (
    <section>
      <form onSubmit={handleSubmit} noValidate>
        {/* page title with the cancel and save buttons: */}
        <div className="create-header">
          <h1>Make your own recipe</h1>
          <div className="create-actions">
            <button type="button" className="btn btn-outline" onClick={() => navigate(-1)}>Cancel</button>
            <button type="submit" className="btn">Save recipe</button>
          </div>
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        {/* main cards on the left, visibility card on the right, stacks on mobile: */}
        <div className="create-layout">
          <div className="create-main">
            <div className="card">
              <h2>Basics</h2>
              <div className="field-grid">
                <label className="full">Title
                  <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label className="full">Short description
                  <textarea rows="2" value={description} onChange={(e) => setDescription(e.target.value)} />
                </label>
                <label>Total time (mins)
                  <input type="number" min="0" value={time} onChange={(e) => setTime(e.target.value)} />
                </label>
                <label>Serves
                  <input type="number" min="1" value={serves} onChange={(e) => setServes(e.target.value)} />
                </label>
                <label>Difficulty
                  <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                    <option>Easy</option>
                    <option>Medium</option>
                    <option>Hard</option>
                  </select>
                </label>
                <label>Category
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="card">
              <h2>Photos</h2>
              <label>Add photos
                <input type="file" accept="image/*" multiple onChange={handlePhotos} />
              </label>
              {photos.length > 0 && (
                <div className="photo-previews">
                  {photos.map((photo, index) => (
                    <figure key={photo.url}>
                      <img src={photo.url} alt={photo.name} />
                      {/* the first photo is used as the cover: */}
                      {index === 0 && <figcaption>Cover</figcaption>}
                    </figure>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <h2>Ingredients</h2>
              {ingredients.map((row, index) => (
                <div className="ingredient-row" key={row.rowId}>
                  <input
                    type="text"
                    placeholder="Qty"
                    aria-label={`Quantity ${index + 1}`}
                    value={row.qty}
                    onChange={(e) => updateIngredient(row.rowId, 'qty', e.target.value)}
                  />
                  <select
                    aria-label={`Unit ${index + 1}`}
                    value={row.unit}
                    onChange={(e) => updateIngredient(row.rowId, 'unit', e.target.value)}
                  >
                    {units.map((u) => (
                      <option key={u} value={u}>{u || 'unit'}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Ingredient"
                    aria-label={`Ingredient ${index + 1}`}
                    value={row.name}
                    onChange={(e) => updateIngredient(row.rowId, 'name', e.target.value)}
                  />
                  <button
                    type="button"
                    className="remove-btn"
                    aria-label={`Remove ingredient ${index + 1}`}
                    onClick={() => setIngredients(ingredients.filter((r) => r.rowId !== row.rowId))}
                  >
                    ×
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn-outline" onClick={() => setIngredients([...ingredients, newIngredient()])}>
                Add ingredient
              </button>
            </div>

            <div className="card">
              <h2>Steps</h2>
              {steps.map((row, index) => (
                <div className="step-row" key={row.rowId}>
                  <span className="step-number">{index + 1}</span>
                  <textarea
                    rows="2"
                    aria-label={`Step ${index + 1}`}
                    value={row.text}
                    onChange={(e) => updateStep(row.rowId, e.target.value)}
                  />
                  <button
                    type="button"
                    className="remove-btn"
                    aria-label={`Remove step ${index + 1}`}
                    onClick={() => setSteps(steps.filter((r) => r.rowId !== row.rowId))}
                  >
                    ×
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn-outline" onClick={() => setSteps([...steps, newStep()])}>
                Add step
              </button>
            </div>
          </div>

          <aside className="card create-side">
            <h2>Who can see this?</h2>
            <label className={`radio-card ${visibility === 'public' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="visibility"
                value="public"
                checked={visibility === 'public'}
                onChange={(e) => setVisibility(e.target.value)}
              />
              <span>
                <strong>Public</strong>
                <span className="meta">Anyone can find and cook it.</span>
              </span>
            </label>
            <label className={`radio-card ${visibility === 'private' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="visibility"
                value="private"
                checked={visibility === 'private'}
                onChange={(e) => setVisibility(e.target.value)}
              />
              <span>
                <strong>Private</strong>
                <span className="meta">Only you can see it.</span>
              </span>
            </label>
          </aside>
        </div>
      </form>
    </section>
  )
}

export default CreateRecipe
