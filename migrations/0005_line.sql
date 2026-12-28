-- A phone line of the business's own (a spare Android phone): the code the phone signs in with, kept only as a hash, and what the
-- phone last said about itself (its model, its Android, practice or real) with the time it was last heard from.
ALTER TABLE businesses ADD COLUMN line_code TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN line_device TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN line_seen_at TEXT NOT NULL DEFAULT '';
