-- whether the rep says by itself that it is an AI assistant (in its greeting). Asked directly, it always says so.
ALTER TABLE businesses ADD COLUMN announce_ai INTEGER NOT NULL DEFAULT 0;
