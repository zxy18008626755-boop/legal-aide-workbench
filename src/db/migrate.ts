import fs from "node:fs";
import path from "node:path";
import type { SqliteDatabase } from "./connection";

const MIGRATIONS_TABLE = "schema_migrations";

export function runMigrations(db: SqliteDatabase, migrationsDir: string) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Migrations directory not found: ${migrationsDir}`);
  }

  const applied = new Set(
    db
      .prepare(`SELECT version FROM ${MIGRATIONS_TABLE}`)
      .all()
      .map((row) => String((row as { version: string }).version)),
  );
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => /^\d+_.+\.sql$/i.test(file))
    .sort();

  const applyMigration = db.transaction((file: string, sql: string) => {
    db.exec(sql);
    db.prepare(`INSERT INTO ${MIGRATIONS_TABLE} (version) VALUES (?)`).run(file);
  });

  for (const file of files) {
    if (applied.has(file)) continue;
    applyMigration(file, fs.readFileSync(path.join(migrationsDir, file), "utf8"));
  }
}
