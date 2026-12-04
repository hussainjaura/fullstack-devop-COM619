-- profile stuff for the account page, a short bio and a profile picture:
ALTER TABLE users ADD COLUMN bio VARCHAR(500) NOT NULL DEFAULT '';

-- the picture is kept in the database as bytes so we dont need a separate file store:
-- the client shrinks it first so these stay small:
ALTER TABLE users ADD COLUMN avatar BYTEA;
ALTER TABLE users ADD COLUMN avatar_type TEXT CHECK (avatar_type IN ('image/png', 'image/jpeg', 'image/webp'));
ALTER TABLE users ADD COLUMN avatar_updated_at TIMESTAMPTZ;
