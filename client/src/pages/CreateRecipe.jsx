import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api.js'
import { getPreferences } from '../data/preferences.js'
import { useAuth } from '../lib/auth.js'

const units = ['', 'g', 'kg', 'ml', 'L', 'tsp', 'tbsp', 'cup', 'pinch', 'tin', 'clove']
// baking and curries are home page filters too so they need to be pickable here:
const categories = ['Breakfast', 'Lunch', 'Dinner', 'Dessert', 'Baking', 'Curries', 'Snack', 'Drink']

// each ingredient and step row needs its own id so React keeps the right row when one is removed:
let nextRowId = 1
const newIngredient = () => ({ rowId: nextRowId++, qty: '', unit: '', name: '' })
const newStep = () => ({ rowId: nextRowId++, text: '' })

// the api only takes a 64kb json body so the cover photo gets shrunk in the browser first:
// it keeps going smaller and lower quality until it fits, then gets sent as a data url in imageUrl:
async function photoToDataUrl(file) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  for (const [width, quality] of [[800, 0.75], [640, 0.65], [480, 0.55], [360, 0.5]]) {
    const scale = Math.min(1, width / bitmap.width)
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    // white background first so see through pngs dont go black as a jpeg:
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length <= 45000) return url
  }
  throw new Error('That photo is too big, try a smaller one.')
}

// page for making your own recipe:
// the author is the logged in user's name now, guests still show as "You":
// /recipes/:id/edit uses this same page, it just fills the form in first and saves with PATCH:
function CreateRecipe() {
  const navigate = useNavigate()
  const { id } = useParams()
  const editing = Boolean(id)
  const { user, loading, error: authError } = useAuth()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  //error fix :)
  const [prepMinutes, setPrepMinutes] = useState('')
  const [cookMinutes, setCookMinutes] =useState('')
  const [busy, setBusy] = useState(false)

  const [serves, setServes] = useState('')
  const [difficulty, setDifficulty] = useState('Easy')
  const [category, setCategory] = useState('Dinner')
  const [vegetarian, setVegetarian] = useState(false)
  const [photos, setPhotos] = useState([])
  const [ingredients, setIngredients] = useState([newIngredient()])
  const [steps, setSteps] = useState([newStep()])
  // starts on whatever is picked in the profile preferences:
  const [visibility, setVisibility] = useState(() => (getPreferences().privateByDefault ? 'private' : 'public'))
  const [error, setError] = useState('')
  // tags the form doesnt have a box for, kept so editing doesnt wipe them:
  const [otherTags, setOtherTags] = useState([])
  // null while it loads the recipe, then 'ok' or 'not-yours':
  const [editState, setEditState] = useState(null)

  // when editing, grab the recipe and put everything back into the form:
  // uses the user id not the whole user so it doesnt reload and wipe your changes:
  const userId = user?.id
  useEffect(() => {
    if (!editing || !userId) return
    let cancelled = false
    api(`/recipes/${encodeURIComponent(id)}`).then(({ data: recipe }) => {
      if (cancelled) return
      if (recipe.authorDetails?.id !== userId) return setEditState('not-yours')
      const tags = recipe.tags || []
      setTitle(recipe.title)
      setDescription(recipe.description || '')
      setPrepMinutes(String(recipe.prepMinutes))
      setCookMinutes(String(recipe.cookMinutes))
      setServes(String(recipe.servings))
      setDifficulty(recipe.difficulty)
      setCategory(categories.find(c => tags.includes(c.toLowerCase())) || 'Dinner')
      setVegetarian(tags.includes('vegetarian'))
      setVisibility(recipe.visibility === 'private' || tags.includes('private') ? 'private' : 'public')
      setOtherTags(tags.filter(tag => !['vegetarian', 'private', ...categories.map(c => c.toLowerCase())].includes(tag)))
      // the old cover has no file, its just the saved url so it gets sent back as it is:
      setPhotos(recipe.imageUrl ? [{ name: 'Current photo', url: recipe.imageUrl }] : [])
      setIngredients(recipe.ingredients.map(item => ({ ...newIngredient(), qty: item.quantity, unit: item.unit || '', name: item.name })))
      setSteps(recipe.instructions.map(text => ({ ...newStep(), text })))
      setEditState('ok')
    }).catch(failure => {
      // a 404 is what the api gives for someone elses private recipe too:
      if (!cancelled) setEditState(failure.status === 404 ? 'not-yours' : failure.message)
    })
    return () => { cancelled = true }
  }, [editing, id, userId])

  if (loading) return <p role="status">Checking your session…</p>
  if (authError) return <p role="alert">{authError}</p>
  // guests get a proper card now instead of the plain red 401 line, login brings them back here:
  if (!user) return (
    <section className="card guest-card">
      <h1>{editing ? 'Log in to edit your recipe' : 'Got a recipe to share?'}</h1>
      <p>{editing ? 'You need to be logged in as the person who posted it.' : 'Log in or make a free account to post your own recipes to Solent Spoon.'}</p>
      <div className="guest-actions">
        <Link className="btn btn-primary" to="/login" state={{ from: editing ? `/recipes/${id}/edit` : '/recipes/new' }}>Log in</Link>
        <Link className="btn btn-outline" to="/signup" state={{ from: editing ? `/recipes/${id}/edit` : '/recipes/new' }}>Sign up</Link>
      </div>
    </section>
  )
  if (editing && !editState) return <p role="status">Loading recipe…</p>
  // same card style as the guest one if its not your recipe:
  if (editing && editState !== 'ok') return (
    <section className="card guest-card">
      <h1>{editState === 'not-yours' ? "You can't edit this recipe" : 'Something went wrong'}</h1>
      <p>{editState === 'not-yours' ? 'Only the person who posted a recipe can edit it.' : editState}</p>
      <div className="guest-actions">
        <Link className="btn btn-primary" to="/">Back to recipes</Link>
      </div>
    </section>
  )

  // previews use URL.createObjectURL so the image shows before anything is uploaded:
  // a recipe only has one imageUrl so its just the one cover photo now, picking again swaps it:
  function handlePhotos(e) {
    const files = Array.from(e.target.files).slice(0, 1)
    photos.forEach(photo => URL.revokeObjectURL(photo.url))
    setPhotos(files.map((file) => ({ name: file.name, url: URL.createObjectURL(file), file })))
    e.target.value = ''
  }

  function updateIngredient(rowId, field, value) {
    setIngredients(ingredients.map((row) => (row.rowId === rowId ? { ...row, [field]: value } : row)))
  }

  function updateStep(rowId, value) {
    setSteps(steps.map((row) => (row.rowId === rowId ? { ...row, text: value } : row)))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
  
    setError('')
  
    const filledIngredients = ingredients.filter(row => row.name.trim())
    const filledSteps = steps.filter(row => row.text.trim())
  
    if (!title.trim() || !filledIngredients.length || !filledSteps.length) {
      setError('Please add a title, at least one ingredient and at least one step.')
      return
    }
  
    const prep = Number(prepMinutes)
    const cook = Number(cookMinutes)
    const portions = Number(serves)
  
    if (
      !prepMinutes.trim() ||
      !cookMinutes.trim() ||
      !Number.isInteger(prep) ||
      !Number.isInteger(cook) ||
      prep < 0 || prep > 10080 ||
      cook < 0 || cook > 10080
    ) {
      setError('Prep and cooking times must be whole numbers from 0 to 10080.')
      return
    }
    if (
      !serves.trim() ||
      !Number.isInteger(portions) ||
      portions < 1 || portions > 100
    ) {
      setError('Serves must be a whole number from 1 to 100.')
      return
    }
    if (filledIngredients.some(row => !row.qty.trim())) {
      setError('Add a quantity for each ingredient, such as 100 or to taste.')
      return
    }
    setBusy(true)
  

    try {
      // shrink the cover photo before sending, no photo just leaves imageUrl out:
      // an old photo from editing has no file so it keeps its url:
      const imageUrl = photos.length ? (photos[0].file ? await photoToDataUrl(photos[0].file) : photos[0].url) : null
      const result = await api(editing ? `/recipes/${id}` : '/recipes', {
        method: editing ? 'PATCH' : 'POST',
        body: {
          title: title.trim(),
          description: description.trim(),
          prepMinutes: prep,
          cookMinutes: cook,
          servings: portions,
          difficulty: difficulty.toLowerCase(),
          // vegetarian is a tick box not a category since a curry can be vegetarian as well:
          // private ones get a private tag as well as visibility so older private recipes still work:
          tags: [category.toLowerCase(), ...otherTags, ...(vegetarian ? ['vegetarian'] : []), ...(visibility === 'private' ? ['private'] : [])],
          visibility,
          ingredients: filledIngredients.map(row => ({
            name: row.name.trim(),
            quantity: row.qty.trim(),
            unit: row.unit,
          })),
          instructions: filledSteps.map(row => row.text.trim()),
          // editing sends null when the photo got removed so the old one actually goes:
          ...((imageUrl || editing) && { imageUrl }),
        },
      })
  

      navigate(`/recipes/${result.data.id}`)
    } catch (failure) {
      setError(failure.message)
    } finally {

      setBusy(false)
    }
  }

  return (
    <section>
      <form onSubmit={handleSubmit} noValidate>
        {/* page title with the cancel and save buttons: */}
        <div className="create-header">
          <h1>{editing ? 'Edit recipe' : 'Make your own recipe'}</h1>
          <div className="create-actions">
            {/* if you opened this page straight from a link there is nothing to go back to so cancel goes home: */}
            <button type="button" className="btn btn-outline" onClick={() => (window.history.state?.idx ? navigate(-1) : navigate('/'))}>Cancel</button>
            <button type="submit" className="btn" disabled = {busy}>
              {busy ? 'Saving...' : editing ? 'Save changes' : 'Save recipe'}
              </button>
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
                  {/* same limits as the api so you cant type more than it will save: */}
                  <input type="text" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                <label className="full">Short description
                  <textarea rows="2" maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
                </label>
                <label>Prep time (mins)
                  <input type="number" min="0" max="10080" step="1" value={prepMinutes} onChange={e => setPrepMinutes(e.target.value)}/>
                </label>

                <label>Cooking time (mins)
                  <input type="number" min="0" max="10080" step="1" value={cookMinutes} onChange={e => setCookMinutes(e.target.value)}/>
                </label>

                <label>Serves
                  <input type="number" min="1" max="100" step="1" value={serves} onChange={e => setServes(e.target.value)}/>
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
                <label className="full checkbox-label">
                  <input type="checkbox" checked={vegetarian} onChange={(e) => setVegetarian(e.target.checked)} />
                  Vegetarian
                </label>
              </div>
            </div>

            <div className="card">
              <h2>Photos</h2>
              <label>Add a cover photo
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotos} />
              </label>
              {photos.length > 0 && (
                <div className="photo-previews">
                  {photos.map((photo, index) => (
                    <figure key={photo.url}>
                      <img src={photo.url} alt={photo.name} />
                      {/* the first photo is used as the cover: */}
                      {index === 0 && <figcaption>Cover</figcaption>}
                      <button
                        type="button"
                        className="btn btn-outline"
                        aria-label={`Remove photo ${photo.name}`}
                        onClick={() => {
                          URL.revokeObjectURL(photo.url)
                          setPhotos(photos.filter(item => item.url !== photo.url))
                        }}
                      >
                        Remove photo
                      </button>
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
