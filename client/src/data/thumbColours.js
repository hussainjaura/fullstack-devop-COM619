// the four soft colours the figma thumbnails use, picked by the recipe id so it stays the same:
// used by the recipe cards and the banner on the recipe page so they match:
const thumbColours = ['tomato', 'saffron', 'basil', 'oat']

export function thumbColour(id) {
  return thumbColours[id % thumbColours.length]
}
