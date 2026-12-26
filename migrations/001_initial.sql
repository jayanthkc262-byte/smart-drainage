CREATE TABLE owners (name TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL);
CREATE TABLE devices (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES owners(name), digest TEXT UNIQUE NOT NULL,
 source TEXT NOT NULL, mount REAL, low REAL NOT NULL DEFAULT 1, rise REAL NOT NULL DEFAULT 5,
 last REAL, boot TEXT, seq INTEGER, due INTEGER
);
CREATE TABLE readings (
 device TEXT NOT NULL REFERENCES devices(id), boot TEXT NOT NULL, seq INTEGER NOT NULL,
 t REAL NOT NULL, received REAL NOT NULL, current INTEGER NOT NULL, body TEXT NOT NULL,
 PRIMARY KEY(device,boot,seq)
);
CREATE INDEX timeline ON readings(device,current,t);
CREATE TABLE incidents (
 id INTEGER PRIMARY KEY, device TEXT REFERENCES devices(id), kind TEXT, evidence TEXT,
 opened REAL, acknowledged REAL, resolved REAL, escalated INTEGER DEFAULT 0
);
CREATE UNIQUE INDEX active ON incidents(device,kind) WHERE resolved IS NULL;
CREATE TABLE audit (id INTEGER PRIMARY KEY, actor TEXT, action TEXT, at REAL);
CREATE TABLE reports (device TEXT, period TEXT, end INTEGER, data BLOB, PRIMARY KEY(device,period,end));
CREATE TABLE jobs (id TEXT PRIMARY KEY, at REAL);
CREATE TABLE subscriptions (owner TEXT REFERENCES owners(name), channel TEXT, target TEXT, active INTEGER, PRIMARY KEY(owner,channel));
CREATE TABLE outbox (id INTEGER PRIMARY KEY, device TEXT, message TEXT, channel TEXT, at REAL,
 state TEXT, attempts INTEGER DEFAULT 0, retry REAL, log TEXT DEFAULT '');
PRAGMA user_version=1;
