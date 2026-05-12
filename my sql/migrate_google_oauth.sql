-- Run this in your MySQL database (chatdb)
-- Adds email, google_id, and avatar columns needed for Google OAuth login

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email VARCHAR(255) UNIQUE,
  ADD COLUMN IF NOT EXISTS google_id VARCHAR(255) UNIQUE,
  ADD COLUMN IF NOT EXISTS avatar VARCHAR(500);

-- Optional: Add index for faster email lookups
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
