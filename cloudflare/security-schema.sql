CREATE TABLE IF NOT EXISTS security_events (
 id INTEGER PRIMARY KEY,
 happened INTEGER NOT NULL,
 kind TEXT NOT NULL,
 subject TEXT,
 client TEXT NOT NULL,
 location TEXT NOT NULL
);
