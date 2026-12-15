CREATE TABLE IF NOT EXISTS google_links (
  slot TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  sealed TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS google_pending (
  state TEXT PRIMARY KEY,
  slot TEXT NOT NULL,
  expires INTEGER NOT NULL
);
