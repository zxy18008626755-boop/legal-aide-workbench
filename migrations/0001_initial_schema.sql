CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS matters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT '其他',
  client TEXT DEFAULT '',
  opponent TEXT DEFAULT '',
  authority TEXT DEFAULT '',
  case_number TEXT DEFAULT '',
  stage TEXT DEFAULT '',
  owner TEXT DEFAULT '',
  assistants TEXT DEFAULT '',
  start_date TEXT,
  status TEXT NOT NULL DEFAULT '进行中',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS work_logs (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  log_date TEXT NOT NULL DEFAULT (date('now')),
  work_type TEXT DEFAULT '',
  content TEXT NOT NULL,
  handler TEXT DEFAULT '',
  participants TEXT DEFAULT '',
  hours REAL DEFAULT 0,
  output TEXT DEFAULT '',
  next_step TEXT DEFAULT '',
  done INTEGER NOT NULL DEFAULT 0,
  billable INTEGER NOT NULL DEFAULT 1,
  out_of_scope INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS deadlines (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  matter_text TEXT NOT NULL,
  basis TEXT DEFAULT '',
  start_date TEXT,
  days INTEGER DEFAULT 0,
  due_date TEXT NOT NULL,
  remind_date TEXT,
  responsible TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT '待处理',
  risk TEXT NOT NULL DEFAULT '中',
  ref_doc TEXT DEFAULT '',
  confirmed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS todos (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  source TEXT DEFAULT '',
  responsible TEXT DEFAULT '',
  collaborator TEXT DEFAULT '',
  priority TEXT NOT NULL DEFAULT '中',
  due_date TEXT,
  blocker TEXT DEFAULT '',
  next_action TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT '待处理',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  file_type TEXT DEFAULT '',
  author TEXT DEFAULT '',
  reviser TEXT DEFAULT '',
  doc_date TEXT DEFAULT (date('now')),
  version TEXT DEFAULT 'v1',
  sent_to TEXT DEFAULT '',
  link TEXT DEFAULT '',
  sent INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS risks (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  level TEXT NOT NULL DEFAULT '中',
  status TEXT NOT NULL DEFAULT '待评估',
  identified_date TEXT DEFAULT (date('now')),
  responsible TEXT DEFAULT '',
  mitigation TEXT DEFAULT '',
  impact TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS communications (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  comm_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  channel TEXT DEFAULT '',
  counterparty TEXT DEFAULT '',
  subject TEXT NOT NULL,
  summary TEXT DEFAULT '',
  participants TEXT DEFAULT '',
  follow_up TEXT DEFAULT '',
  attachment_link TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  expense_date TEXT NOT NULL DEFAULT (date('now')),
  category TEXT DEFAULT '',
  description TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  currency TEXT DEFAULT 'CNY',
  payment_method TEXT DEFAULT '',
  payer TEXT DEFAULT '',
  reimbursable INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT '待提交',
  receipt_link TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS file_assets (
  id TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  relative_path TEXT NOT NULL UNIQUE,
  mime_type TEXT DEFAULT '',
  extension TEXT DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER IF NOT EXISTS matters_touch_updated_at
AFTER UPDATE ON matters
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE matters SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS work_logs_touch_updated_at
AFTER UPDATE ON work_logs
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE work_logs SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS deadlines_touch_updated_at
AFTER UPDATE ON deadlines
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE deadlines SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS todos_touch_updated_at
AFTER UPDATE ON todos
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE todos SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS documents_touch_updated_at
AFTER UPDATE ON documents
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE documents SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS risks_touch_updated_at
AFTER UPDATE ON risks
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE risks SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS communications_touch_updated_at
AFTER UPDATE ON communications
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE communications SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS expenses_touch_updated_at
AFTER UPDATE ON expenses
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE expenses SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;

CREATE TRIGGER IF NOT EXISTS file_assets_touch_updated_at
AFTER UPDATE ON file_assets
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE file_assets SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;
