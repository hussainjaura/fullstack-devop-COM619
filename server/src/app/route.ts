/**
 * @module route.ts
 * API discovery at the server root; provides endpoint locations without accessing PostgreSQL.
 */
/**
 * Offers a small discovery response for clients checking the backend address.
 * @returns A JSON API index; no database access or persistent side effects.
 */
export function GET() {
  return Response.json({
    name: "Recipes API", version: "1.0.0",
    endpoints: {
      health: "/api/health", recipes: "/api/recipes", register: "/api/auth/register",
      login: "/api/auth/login", logout: "/api/auth/logout", me: "/api/auth/me",
      myRecipes: "/api/me/recipes", favorites: "/api/me/favorites", like: "/api/recipes/{id}/like",
      comments: "/api/recipes/{id}/comments"
    }
  });
}
