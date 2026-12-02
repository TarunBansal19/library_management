CREATE TABLE IF NOT EXISTS titles (
 id text PRIMARY KEY, title text NOT NULL, author text NOT NULL, genre text NOT NULL,
 description text NOT NULL DEFAULT '', year integer, cover text, position integer NOT NULL DEFAULT 1000
);
CREATE TABLE IF NOT EXISTS copies (id text PRIMARY KEY, title_id text NOT NULL REFERENCES titles, circulating boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS members (id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, password_hash text NOT NULL, coordinator boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS sessions (token text PRIMARY KEY, member_id text NOT NULL REFERENCES members, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS saved (member_id text NOT NULL REFERENCES members, title_id text NOT NULL REFERENCES titles, PRIMARY KEY(member_id,title_id));
CREATE TABLE IF NOT EXISTS loans (id text PRIMARY KEY, copy_id text NOT NULL REFERENCES copies, member_id text NOT NULL REFERENCES members, status text NOT NULL CHECK(status IN ('requested','issued','returned','declined','cancelled')), created timestamptz NOT NULL DEFAULT now(), issued timestamptz, due timestamptz, returned timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS active_loan ON loans(copy_id) WHERE status IN ('requested','issued');
CREATE TABLE IF NOT EXISTS donations (id text PRIMARY KEY, member_id text NOT NULL REFERENCES members, title text NOT NULL, author text NOT NULL, genre text NOT NULL, condition text NOT NULL, note text NOT NULL, status text NOT NULL DEFAULT 'pending', created timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS offers (id text PRIMARY KEY, member_id text NOT NULL REFERENCES members, title text NOT NULL, author text NOT NULL, wanted text NOT NULL, condition text NOT NULL, status text NOT NULL DEFAULT 'open', created timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS proposals (id text PRIMARY KEY, offer_id text NOT NULL REFERENCES offers, member_id text NOT NULL REFERENCES members, book text NOT NULL, status text NOT NULL DEFAULT 'requested', created timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS active_proposal ON proposals(offer_id,member_id) WHERE status IN ('requested','accepted');
