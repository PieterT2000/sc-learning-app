-- Encrypted copies of people's progress, for syncing between devices (lib/syncStore.ts).
CREATE TABLE sync_copies (id TEXT PRIMARY KEY, data TEXT NOT NULL, version INTEGER NOT NULL, updated_at TEXT NOT NULL);
