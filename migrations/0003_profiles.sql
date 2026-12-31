-- Usernames and the leaderboard (lib/profileStore.ts). `id` comes from the sync code and proves who owns the row, so it never leaves the server; `public_id` is what other people's devices see.
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  username TEXT,
  name_key TEXT UNIQUE, -- the username in lower case
  renamed_at TEXT, -- missing until the first change
  status TEXT, -- 'removed': must choose another name; 'banned': may not have one
  last_name TEXT, -- the banned name
  banned_at TEXT,
  public INTEGER NOT NULL DEFAULT 0,
  public_at TEXT, -- when this name became public
  reports INTEGER NOT NULL DEFAULT 0,
  catechism TEXT NOT NULL DEFAULT 'shorter',
  week TEXT, -- the Sunday the points are for
  points INTEGER NOT NULL DEFAULT 0,
  points_at TEXT, -- when the points were reached: the earlier wins a tie
  figures TEXT, -- JSON (PublicFigures in lib/leaderboard.ts)
  synced_at TEXT NOT NULL
);
CREATE INDEX profiles_board ON profiles (week, points DESC, points_at) WHERE public = 1;
-- Names that were removed. Nobody can take them again.
CREATE TABLE blocked_names (name_key TEXT PRIMARY KEY, at TEXT NOT NULL);
