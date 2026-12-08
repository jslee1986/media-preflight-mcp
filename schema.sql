CREATE TABLE IF NOT EXISTS beta_keys (
 key_hash TEXT PRIMARY KEY CHECK(length(key_hash)=64),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1))
);
CREATE TABLE IF NOT EXISTS daily_usage (
 key_hash TEXT NOT NULL REFERENCES beta_keys(key_hash),
 day TEXT NOT NULL,
 count INTEGER NOT NULL CHECK(count BETWEEN 1 AND 50),
 PRIMARY KEY(key_hash, day)
);
