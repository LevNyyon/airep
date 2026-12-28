-- settings of the whole install. openai_key: the OpenAI key the operator put in on Settings, OpenAI (encrypted; hint = its last four)
CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL, hint TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL);
