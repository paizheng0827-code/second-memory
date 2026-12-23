CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  auth TEXT NOT NULL UNIQUE,
  handle TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  ranked INTEGER NOT NULL DEFAULT 0,
  share INTEGER NOT NULL DEFAULT 0,
  learned INTEGER NOT NULL DEFAULT 0,
  last_request INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX leaderboard ON members(ranked, learned DESC, id);
--> statement-breakpoint
CREATE TABLE links (
  a INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  b INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  initiator INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending','friend','blocked')),
  since INTEGER NOT NULL,
  PRIMARY KEY(a,b),
  CHECK(a<b AND initiator IN (a,b))
);
--> statement-breakpoint
CREATE INDEX links_by_b ON links(b);
--> statement-breakpoint
CREATE TABLE achievements (
  member INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('goal','exam')),
  value INTEGER NOT NULL,
  sent INTEGER NOT NULL,
  PRIMARY KEY(member,day,kind)
);
--> statement-breakpoint
CREATE INDEX recent_achievements ON achievements(sent);
--> statement-breakpoint
CREATE TABLE joins (bucket TEXT PRIMARY KEY, expires INTEGER NOT NULL, attempts INTEGER NOT NULL);
