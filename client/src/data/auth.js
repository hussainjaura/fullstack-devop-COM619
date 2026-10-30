// placeholder login and sign up until the auth endpoints are ready:
// only the name, email and bio are kept in localStorage, NOT the password;
// the real password check happens on the backend when it is done:
const USER_KEY = 'currentUser'
const ACCOUNTS_KEY = 'accounts'

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

export function getCurrentUser() {
  return read(USER_KEY, null)
}

// same rules as the figma sign up page, password needs 10 characters:
export function validateSignup({ name, email, password, agreed }) {
  const errors = {}
  if (!name.trim()) errors.name = 'Please enter a display name.'
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Please enter a valid email.'
  if (password.length < 10) errors.password = 'Use at least 10 characters.'
  if (!agreed) errors.agreed = 'Please agree to the terms to continue.'
  return errors
}

export function signUp({ name, email }) {
  const user = { name: name.trim(), email: email.trim().toLowerCase(), bio: '' }
  // accounts are remembered by email so logging in again brings the name back:
  const accounts = read(ACCOUNTS_KEY, {})
  accounts[user.email] = user
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
  localStorage.setItem(USER_KEY, JSON.stringify(user))
  return user
}

export function logIn({ email }) {
  const key = email.trim().toLowerCase()
  // if they never signed up on this browser the part before the @ is used as the name for now:
  const user = read(ACCOUNTS_KEY, {})[key] || { name: key.split('@')[0], email: key, bio: '' }
  localStorage.setItem(USER_KEY, JSON.stringify(user))
  return user
}

export function updateUser(changes) {
  const user = { ...getCurrentUser(), ...changes }
  const accounts = read(ACCOUNTS_KEY, {})
  accounts[user.email] = user
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
  localStorage.setItem(USER_KEY, JSON.stringify(user))
  return user
}

export function logOut() {
  localStorage.removeItem(USER_KEY)
}

// removes the account from this browser, becomes a DELETE call to the API later:
export function deleteAccount() {
  const user = getCurrentUser()
  if (user) {
    const accounts = read(ACCOUNTS_KEY, {})
    delete accounts[user.email]
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
  }
  logOut()
}
