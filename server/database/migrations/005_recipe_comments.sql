-- comments people leave on a recipe, anyone can read them but only the writer can edit or delete:
CREATE TABLE recipe_comments (
  id UUID PRIMARY KEY,
  recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- the recipe page loads them oldest first so this index covers that:
CREATE INDEX recipe_comments_recipe_idx ON recipe_comments(recipe_id, created_at);
