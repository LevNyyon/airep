-- whether the rep may email a caller (a booking confirmation, or facts they asked for), from the address it reports to
ALTER TABLE businesses ADD COLUMN mail_callers INTEGER NOT NULL DEFAULT 0;
