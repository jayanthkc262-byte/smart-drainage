CREATE TABLE phone_links (
 sender TEXT PRIMARY KEY NOT NULL,
 invitation TEXT UNIQUE,
 receiver TEXT UNIQUE,
 station INTEGER NOT NULL,
 expires INTEGER NOT NULL,
 secret TEXT,
 message TEXT,
 last_test INTEGER NOT NULL DEFAULT 0,
 last_level INTEGER NOT NULL DEFAULT 0,
 receipt TEXT
);
--> statement-breakpoint
CREATE INDEX phone_expiry ON phone_links(expires);
