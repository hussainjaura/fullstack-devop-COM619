import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import RecipeCard from '../components/RecipeCard.jsx'
import Toggle from '../components/Toggle.jsx'
import { getCurrentUser, updateUser, logOut, deleteAccount } from '../data/auth.js'
import { getFavouriteIds, clearFavourites } from '../data/favourites.js'
import { getPreferences, savePreferences } from '../data/preferences.js'
import { getAllRecipes, getUserRecipes } from '../data/userRecipes.js'

// profile page from the figma profile and settings screen:
// three tabs, my recipes, favourites and settings:
const tabs = ['My recipes', 'Favourites', 'Settings']

// the two button choice boxes for units and oven temperature:
function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={value === o.value ? 'active' : ''}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Profile() {
  const navigate = useNavigate()
  const [user, setUser] = useState(getCurrentUser)
  const [activeTab, setActiveTab] = useState('My recipes')

  // settings form starts with what is already saved:
  const [name, setName] = useState(user?.name || '')
  const [bio, setBio] = useState(user?.bio || '')
  const [email, setEmail] = useState(user?.email || '')
  const [photo, setPhoto] = useState(null)
  const [savedMessage, setSavedMessage] = useState('')
  const [prefs, setPrefs] = useState(getPreferences)

  // guests get sent to log in or sign up instead of seeing an empty profile:
  if (!user) {
    return (
      <section className="card profile-guest">
        <h1>My profile</h1>
        <p>Log in or sign up to see your recipes and favourites.</p>
        <div className="create-actions">
          <Link to="/login" className="btn btn-outline">Log in</Link>
          <Link to="/signup" className="btn">Sign up</Link>
        </div>
      </section>
    )
  }

  // user recipes are all made on this browser so they all count as "mine" for now;
  // this becomes a filter by the user id when the API is ready:
  const myRecipes = getUserRecipes()
  const favouriteIds = getFavouriteIds()
  const favourites = getAllRecipes().filter((r) => favouriteIds.includes(r.id))
  const initial = user.name.charAt(0).toUpperCase()

  function handleSaveProfile(e) {
    e.preventDefault()
    if (!name.trim()) {
      setSavedMessage('Display name cannot be empty.')
      return
    }
    setUser(updateUser({ name: name.trim(), bio: bio.trim(), email: email.trim() }))
    setSavedMessage('Profile saved.')
  }

  // the photo is only previewed for now, uploading needs the backend storage:
  function handlePhoto(e) {
    const file = e.target.files[0]
    if (file) setPhoto(URL.createObjectURL(file))
  }

  // every preference saves straight away so there is no save button on that card:
  function changePref(key, value) {
    setPrefs(savePreferences({ [key]: value }))
  }

  function handleLogOut() {
    logOut()
    navigate('/')
  }

  function handleDelete() {
    // asks first because this can't be undone:
    if (!window.confirm('Delete your account? This cannot be undone.')) return
    deleteAccount()
    clearFavourites()
    navigate('/')
  }

  return (
    <section className="profile">
      {/* big avatar with the name, bio and counts at the top: */}
      <div className="profile-top">
        <span className="avatar avatar-lg">
          {photo ? <img src={photo} alt="" /> : initial}
        </span>
        <div>
          <h1>{user.name}</h1>
          {user.bio && <p className="meta">{user.bio}</p>}
          <p className="profile-stats">
            <span><strong>{myRecipes.length}</strong> recipes</span>
            <span><strong>{favourites.length}</strong> favourites</span>
          </p>
        </div>
      </div>

      <div className="profile-tabs" role="tablist">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={activeTab === t}
            className={activeTab === t ? 'active' : ''}
            onClick={() => setActiveTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {activeTab === 'My recipes' && (
        myRecipes.length === 0 ? (
          <p className="meta">
            You have not made any recipes yet. <Link to="/recipes/new" className="back-link">Make your first one</Link>
          </p>
        ) : (
          <div className="recipe-grid">
            {myRecipes.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>
        )
      )}

      {activeTab === 'Favourites' && (
        favourites.length === 0 ? (
          <p className="meta">No favourites yet. Press Save on any recipe to keep it here.</p>
        ) : (
          <div className="recipe-grid">
            {favourites.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>
        )
      )}

      {/* profile form on the left, preferences and account on the right, stacks on mobile: */}
      {activeTab === 'Settings' && (
        <div className="settings-layout">
          <form className="card" onSubmit={handleSaveProfile} noValidate>
            <h2>Profile</h2>
            <div className="photo-row">
              <span className="avatar">{photo ? <img src={photo} alt="" /> : initial}</span>
              <span className="meta">Profile picture<br />JPG or PNG, square, up to 2 MB</span>
              <label className="btn btn-outline upload-btn">Upload
                <input type="file" accept="image/png, image/jpeg" onChange={handlePhoto} />
              </label>
            </div>
            <label>Display name
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>Bio
              <textarea rows="3" value={bio} onChange={(e) => setBio(e.target.value)} />
            </label>
            <label>Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {savedMessage && <p className="meta" role="status">{savedMessage}</p>}
            <button type="submit" className="btn btn-primary">Save profile</button>
          </form>

          <div className="settings-side">
            <div className="card">
              <h2>Preferences</h2>
              <div className="pref-row">
                <span>
                  <strong>Dark mode</strong>
                  <span className="meta">Easier on the eyes at night</span>
                </span>
                <Toggle label="Dark mode" checked={prefs.darkMode} onChange={(v) => changePref('darkMode', v)} />
              </div>
              <div className="pref-row">
                <span>
                  <strong>Measurement units</strong>
                  <span className="meta">Used on every recipe you view</span>
                </span>
                <Segmented
                  label="Measurement units"
                  value={prefs.units}
                  onChange={(v) => changePref('units', v)}
                  options={[{ value: 'metric', label: 'Metric (g, ml)' }, { value: 'us', label: 'US (oz, cups)' }]}
                />
              </div>
              <div className="pref-row">
                <span>
                  <strong>Oven temperature</strong>
                  <span className="meta">Shown in recipe steps</span>
                </span>
                <Segmented
                  label="Oven temperature"
                  value={prefs.oven}
                  onChange={(v) => changePref('oven', v)}
                  options={[{ value: 'C', label: '°C' }, { value: 'F', label: '°F' }]}
                />
              </div>
              <div className="pref-row">
                <span>
                  <strong>New recipes are private by default</strong>
                  <span className="meta">You can change this per recipe</span>
                </span>
                <Toggle
                  label="New recipes are private by default"
                  checked={prefs.privateByDefault}
                  onChange={(v) => changePref('privateByDefault', v)}
                />
              </div>
            </div>

            <div className="card account-card">
              <span>
                <strong>Account</strong>
                <span className="meta">Log out or delete your account</span>
              </span>
              <div className="create-actions">
                <button type="button" className="btn btn-outline" onClick={handleLogOut}>Log out</button>
                <button type="button" className="btn btn-danger" onClick={handleDelete}>Delete account</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export default Profile
