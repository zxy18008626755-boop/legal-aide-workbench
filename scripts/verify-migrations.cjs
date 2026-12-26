const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Database = require("better-sqlite3");

const root = path.resolve(__dirname, "..");
const migrationsDir = path.join(root, "migrations");
const dbPath = path.join(os.tmpdir(), `legal-aide-migration-check-${Date.now()}.sqlite`);

const db = new Database(dbPath);

try {
  const migrations = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();

  const pinMigration = "0024_deadlines_home_pin.sql";
  const pinMigrationIndex = migrations.indexOf(pinMigration);
  assert(pinMigrationIndex >= 0, `${pinMigration} is required.`);

  for (const migration of migrations.slice(0, pinMigrationIndex)) {
    db.exec(fs.readFileSync(path.join(migrationsDir, migration), "utf8"));
  }

  db.prepare("INSERT INTO deadlines (id, matter_text, due_date) VALUES (?, ?, ?)").run(
    "legacy-deadline",
    "迁移前期限",
    "2026-09-01",
  );
  const countBefore = db.prepare("SELECT COUNT(*) AS count FROM deadlines").get().count;

  db.exec(fs.readFileSync(path.join(migrationsDir, pinMigration), "utf8"));
  const upgraded = db
    .prepare("SELECT pinned_to_home FROM deadlines WHERE id = ?")
    .get("legacy-deadline");
  assert(upgraded?.pinned_to_home === 0, "Legacy deadlines must default to unpinned.");
  assert(
    db.prepare("SELECT COUNT(*) AS count FROM deadlines").get().count === countBefore,
    "Pin migration must not add or remove deadline rows.",
  );

  for (const migration of migrations.slice(pinMigrationIndex + 1)) {
    db.exec(fs.readFileSync(path.join(migrationsDir, migration), "utf8"));
  }

  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => row.name);

  console.log(`Applied ${migrations.length} migrations.`);
  console.log(`Tables: ${tables.join(", ")}`);
} finally {
  db.close();
  fs.rmSync(dbPath, { force: true });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
