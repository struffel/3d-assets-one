ALTER TABLE Asset ADD COLUMN popularityScore DOUBLE DEFAULT 0;
CREATE INDEX popularityScoreIndex ON Asset (popularityScore);
