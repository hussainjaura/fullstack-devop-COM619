-- Imported public records share the recipe API while keeping source IDs and attribution.
-- This account has no valid password hash or session and cannot authenticate.
INSERT INTO users (id, name, email, password_hash)
VALUES ('00000000-0000-4000-8000-000000000619', 'Food.com dataset', 'foodcom-dataset@invalid.local', 'disabled:dataset-account')
ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = '00000000-0000-4000-8000-000000000619'
    AND email = 'foodcom-dataset@invalid.local' AND password_hash = 'disabled:dataset-account') THEN
    RAISE EXCEPTION 'Reserved Food.com dataset author identity is already in use';
  END IF;
END $$;

ALTER TABLE recipes
  ADD COLUMN source_dataset TEXT,
  ADD COLUMN source_recipe_id TEXT,
  ADD COLUMN source_author_id TEXT,
  ADD COLUMN source_author_name VARCHAR(80),
  ADD COLUMN source_published_at TEXT,
  ADD COLUMN source_category TEXT,
  ADD COLUMN source_rating NUMERIC(5,2),
  ADD COLUMN source_review_count INTEGER,
  ADD COLUMN source_yield TEXT,
  ADD COLUMN source_data JSONB;

CREATE UNIQUE INDEX recipes_source_identity_idx ON recipes(source_dataset, source_recipe_id)
  WHERE source_dataset IS NOT NULL AND source_recipe_id IS NOT NULL;
CREATE INDEX recipes_source_author_idx ON recipes(source_author_id) WHERE source_dataset IS NOT NULL;
