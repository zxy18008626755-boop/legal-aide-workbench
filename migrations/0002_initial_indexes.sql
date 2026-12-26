CREATE INDEX IF NOT EXISTS work_logs_matter_idx ON work_logs(matter_id);
CREATE INDEX IF NOT EXISTS work_logs_date_idx ON work_logs(log_date DESC);

CREATE INDEX IF NOT EXISTS deadlines_matter_idx ON deadlines(matter_id);
CREATE INDEX IF NOT EXISTS deadlines_due_idx ON deadlines(due_date);

CREATE INDEX IF NOT EXISTS todos_matter_idx ON todos(matter_id);
CREATE INDEX IF NOT EXISTS todos_due_idx ON todos(due_date);

CREATE INDEX IF NOT EXISTS documents_matter_idx ON documents(matter_id);
CREATE INDEX IF NOT EXISTS documents_doc_date_idx ON documents(doc_date DESC);

CREATE INDEX IF NOT EXISTS risks_matter_idx ON risks(matter_id);
CREATE INDEX IF NOT EXISTS risks_identified_date_idx ON risks(identified_date DESC);

CREATE INDEX IF NOT EXISTS communications_matter_idx ON communications(matter_id);
CREATE INDEX IF NOT EXISTS communications_date_idx ON communications(comm_date DESC);

CREATE INDEX IF NOT EXISTS expenses_matter_idx ON expenses(matter_id);
CREATE INDEX IF NOT EXISTS expenses_date_idx ON expenses(expense_date DESC);

CREATE INDEX IF NOT EXISTS file_assets_relative_path_idx ON file_assets(relative_path);
