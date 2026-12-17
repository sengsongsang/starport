CREATE TABLE IF NOT EXISTS song_catalog (
  id INTEGER PRIMARY KEY CHECK (id=1),
  revision INTEGER NOT NULL,
  ciphertext TEXT NOT NULL
);
