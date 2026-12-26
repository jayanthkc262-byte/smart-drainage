ALTER TABLE phone_links ADD COLUMN expanded INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE phone_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 sender TEXT NOT NULL REFERENCES phone_links(sender) ON DELETE CASCADE,
 uid TEXT NOT NULL,
 kind TEXT NOT NULL,
 recorded INTEGER NOT NULL,
 body TEXT NOT NULL,
 delivery TEXT NOT NULL,
 acknowledged INTEGER,
 UNIQUE(sender,uid)
);
--> statement-breakpoint
CREATE INDEX phone_timeline ON phone_events(sender,id DESC);
--> statement-breakpoint
CREATE INDEX phone_repeat ON phone_events(sender,kind,recorded DESC);
