import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import AuthProvider from '../components/AuthProvider.jsx'

export const cook = { id: 'test-user', name: 'Hussain', email: 'test@example.com' }
export const curry = {
  id: 4, title: 'Chickpea Curry', time: 35, servings: 4, difficulty: 'Easy',
  author: 'Ravi', tags: ['vegetarian', 'curries'], imageUrl: null,
  ingredients: [{ name: 'chickpeas', quantity: '2', unit: 'tins' }],
  instructions: ['Fry the onion.', 'Add curry paste.', 'Simmer the chickpeas.', 'Top with coriander.'],
  likeCount: 0, likedByMe: false,
}
export const pasta = { ...curry, id: 1, title: 'Basil Pesto Pasta', time: 20, tags: ['vegetarian'] }
export const risotto = { ...curry, id: 2, title: 'Saffron Risotto', time: 40, tags: ['vegetarian'] }
export const cake = { ...curry, id: 5, title: 'Lemon Drizzle Cake', time: 50, tags: ['baking'], instructions: ['Bake at 180C for 40 minutes.'] }
export const tagine = { ...curry, id: 6, title: 'Lamb Tagine', time: 120, tags: [] }
export const recipes = [tagine, cake, curry, risotto, pasta]
export function page(data, totalPages = 1) {
  return { data, pagination: { page: 1, limit: 20, total: data.length, totalPages } }
}
export function response(body, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status })
}

// Simulate only the network; exercise the real provider and API client.
export function mockApi(routes = {}, user = null) {
  const fetchMock = vi.fn(async (path, options = {}) => {
    const method = options.method || 'GET'
    if (path === '/api/auth/me') return response(user ? { data: user } : { error: { message: 'Please log in.' } }, user ? 200 : 401)
    const handler = routes[`${method} ${path}`]
    // recipe pages load comments too so tests that dont care about them get an empty list:
    // comments come in pages now so the empty list needs the pagination bit as well:
    if (!handler && method === 'GET' && /^\/api\/recipes\/[^/]+\/comments$/.test(path)) return response({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } })
    if (!handler) throw new Error(`Unexpected request: ${method} ${path}`)
    return typeof handler === 'function' ? handler(options) : response(handler)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function renderPage(element, initialEntries = ['/']) {
  return render(<MemoryRouter initialEntries={initialEntries}><AuthProvider>{element}</AuthProvider></MemoryRouter>)
}
