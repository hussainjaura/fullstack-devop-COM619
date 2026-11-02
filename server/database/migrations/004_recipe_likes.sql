-- Likes are public appreciation; favorites remain private saved recipes.
CREATE TABLE recipe_likes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, recipe_id)
);

-- The primary key covers user lookups; this index covers counts and recipe deletion.
CREATE INDEX recipe_likes_recipe_idx ON recipe_likes(recipe_id);
