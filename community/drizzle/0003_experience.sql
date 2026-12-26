ALTER TABLE members ADD COLUMN pk_xp INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE members ADD COLUMN rank_xp INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE study_days (
  day TEXT NOT NULL,
  member INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  words INTEGER NOT NULL CHECK(words > 0),
  paid INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, member)
);
--> statement-breakpoint
CREATE INDEX study_member ON study_days(member, day);
--> statement-breakpoint
CREATE INDEX study_pending ON study_days(paid, day);
