-- Apply only to the dedicated starport-finance D1.
CREATE TABLE IF NOT EXISTS moneybook (
  id INTEGER PRIMARY KEY CHECK(id=1),
  revision INTEGER NOT NULL CHECK(revision > 0),
  ciphertext BLOB NOT NULL,
  previous BLOB
) STRICT;
