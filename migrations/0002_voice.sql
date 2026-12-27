-- the voice a business chose for its rep (one of OpenAI's live voices). Empty: the install's default (VOICE).
ALTER TABLE businesses ADD COLUMN voice TEXT NOT NULL DEFAULT '';
