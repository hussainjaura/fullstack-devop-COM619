// the settings from the Preferences card on the profile page:
// kept in localStorage so they stay after a refresh, moves to the user's account later:
const STORAGE_KEY = 'preferences'

export const defaultPreferences = {
  darkMode: false,
  units: 'metric',
  oven: 'C',
  privateByDefault: false,
}

export function getPreferences() {
  try {
    return { ...defaultPreferences, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) }
  } catch {
    return defaultPreferences
  }
}

export function savePreferences(changes) {
  const prefs = { ...getPreferences(), ...changes }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  applyTheme(prefs)
  return prefs
}

// data-theme on the html tag switches the colours in index.css:
export function applyTheme(prefs = getPreferences()) {
  document.documentElement.dataset.theme = prefs.darkMode ? 'dark' : 'light'
}

// swaps oven temperatures like "180C" to fahrenheit when that is picked in the preferences;
// rounded to the nearest 5 like real oven dials:
export function formatTemperature(text, oven) {
  if (oven !== 'F') return text
  return text.replace(/(\d+)\s?C\b/g, (_, c) => `${Math.round((c * 9 / 5 + 32) / 5) * 5}F`)
}
