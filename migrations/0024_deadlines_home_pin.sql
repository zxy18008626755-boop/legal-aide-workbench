ALTER TABLE deadlines
ADD COLUMN pinned_to_home INTEGER NOT NULL DEFAULT 0
CHECK (pinned_to_home IN (0, 1));
