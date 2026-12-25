CREATE TABLE pk_rooms (
  code TEXT PRIMARY KEY,
  host INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  expires INTEGER NOT NULL,
  body TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX pk_expiry ON pk_rooms(expires);
--> statement-breakpoint
CREATE INDEX pk_hosts ON pk_rooms(host);
--> statement-breakpoint
CREATE TABLE pk_slots (
  member INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  room TEXT NOT NULL REFERENCES pk_rooms(code) ON DELETE CASCADE,
  invited INTEGER NOT NULL,
  stamp INTEGER NOT NULL,
  deck TEXT,
  PRIMARY KEY(member,room)
);
--> statement-breakpoint
CREATE INDEX pk_roster ON pk_slots(room);
