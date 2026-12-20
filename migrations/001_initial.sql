-- Initial local schema. Feature-specific tables will be added after
-- the application's purpose and workflows are defined.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_metadata (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
);
