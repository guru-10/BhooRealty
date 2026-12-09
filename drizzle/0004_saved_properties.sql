CREATE TABLE saved_properties (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  saved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (account_id, property_id)
);
