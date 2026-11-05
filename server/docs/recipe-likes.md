# Recipe likes: ERD and SQL review

One user can like many recipes; one recipe can receive likes from many users.
`recipe_likes` joins those records. Its combined primary key prevents duplicate
user/recipe pairs. Favourites remain a separate private save feature.

```mermaid
erDiagram
    users ||--o{ recipes : authors
    users ||--o{ recipe_likes : gives
    recipes ||--o{ recipe_likes : receives
    users {
        uuid id PK
    }
    recipes {
        uuid id PK
        bigint public_id UK
        uuid author_id FK
    }
    recipe_likes {
        uuid user_id PK,FK
        uuid recipe_id PK,FK
        timestamptz created_at
    }
```

Existing tables show only columns relevant to these relationships. The likes
table uses the internal recipe UUID even when the API receives a numeric public ID.

## Migration: `004_recipe_likes.sql`

```sql
CREATE TABLE recipe_likes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, recipe_id)
);

CREATE INDEX recipe_likes_recipe_idx ON recipe_likes(recipe_id);
```

The index speeds up counts and cascade cleanup by recipe. The primary key already
indexes user/recipe lookups. Counts are calculated rather than duplicated in a
counter column that could get out of sync.

## Writes

The server derives `$1` (user UUID) from the authenticated session; it resolves
the URL's recipe ID to `$2` (internal recipe UUID). These are bound parameters,
not interpolated client strings.

Both operations run inside a transaction. Before either write, the server runs
`SELECT id FROM recipes WHERE id = $1 FOR KEY SHARE` with the resolved recipe UUID.
No row means `404`. The lock keeps the recipe from being deleted during the write.

```sql
-- Like: retrying does not add a second row.
INSERT INTO recipe_likes (user_id, recipe_id)
VALUES ($1, $2)
ON CONFLICT (user_id, recipe_id) DO NOTHING;

-- Unlike: only this user's like is removed.
DELETE FROM recipe_likes
WHERE user_id = $1 AND recipe_id = $2;
```

## Read projection

The following expressions are included in recipe queries. `$1` here is the
viewer UUID, or NULL for an anonymous visitor; the actual parameter position
depends on the surrounding query's filters and pagination.

```sql
SELECT r.public_id AS id,
  (SELECT count(*)::int
   FROM recipe_likes l
   WHERE l.recipe_id = r.id) AS "likeCount",
  EXISTS (
    SELECT 1 FROM recipe_likes l
    WHERE l.recipe_id = r.id AND l.user_id = $1::uuid
  ) AS "likedByMe"
FROM recipes r;
```

## Applying and verifying

From `server/`, run `npm run db:migrate`, then start the backend. Run `npm test`
and `npm run build`. For real database/API checks, use the existing README's
disposable test database setup and run `npm run test:integration`.

The new migration must be applied before this backend version is served; health
checks return `503` if the likes table is missing. No remote migration is applied
merely by adding this file.
