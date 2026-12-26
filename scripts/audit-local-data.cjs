const fs = require("node:fs");
const path = require("node:path");
const BetterSqlite3 = require("better-sqlite3");

const LOCAL_FILE_LINK_PREFIX = "local-file:";

const MATTER_REFERENCE_TABLES = [
  ["work_logs", "matter_id"],
  ["deadlines", "matter_id"],
  ["todos", "matter_id"],
  ["documents", "matter_id"],
  ["risks", "matter_id"],
  ["communications", "matter_id"],
  ["expenses", "matter_id"],
  ["agent_fees", "matter_id"],
  ["claims", "matter_id"],
  ["assets", "matter_id"],
  ["notices", "matter_id"],
  ["case_major_events", "matter_id"],
  ["case_deadline_positions", "case_id"],
  ["case_deadline_events", "case_id"],
  ["case_deadline_suspensions", "case_id"],
  ["case_deadline_extensions", "case_id"],
  ["criminal_measure_timeline", "case_id"],
];

const LOCAL_FILE_LINK_COLUMNS = [
  ["documents", "link"],
  ["claims", "attachment_link"],
  ["assets", "attachment_link"],
  ["notices", "attachment_link"],
  ["communications", "attachment_link"],
  ["expenses", "receipt_link"],
  ["case_major_events", "attachment_link"],
];

function auditDatabase({ dbPath, dataRoot }) {
  if (!dbPath) throw new Error("dbPath is required.");
  if (!dataRoot) throw new Error("dataRoot is required.");
  if (!fs.existsSync(dbPath)) throw new Error(`Database file not found: ${dbPath}`);

  const resolvedDataRoot = path.resolve(dataRoot);
  const db = new BetterSqlite3(dbPath, { readonly: true, fileMustExist: true });
  try {
    const issues = [
      ...auditOrphanMatterReferences(db),
      ...auditFileAssets(db, resolvedDataRoot),
      ...auditLocalFileLinks(db, resolvedDataRoot),
    ];

    return {
      dbPath,
      dataRoot: resolvedDataRoot,
      checkedAt: new Date().toISOString(),
      issueCount: issues.length,
      issues,
    };
  } finally {
    db.close();
  }
}

function auditOrphanMatterReferences(db) {
  const issues = [];
  for (const [table, column] of MATTER_REFERENCE_TABLES) {
    if (!hasTable(db, table) || !hasColumn(db, table, column) || !hasTable(db, "matters")) continue;
    const rows = db
      .prepare(
        `SELECT child.id AS id, child.${column} AS referenced_id
         FROM ${table} AS child
         LEFT JOIN matters ON matters.id = child.${column}
         WHERE child.${column} IS NOT NULL AND matters.id IS NULL`,
      )
      .all();

    for (const row of rows) {
      issues.push({
        type: "orphan_matter_reference",
        table,
        column,
        rowId: String(row.id),
        value: String(row.referenced_id),
        message: `${table}.${column} references a missing matter.`,
      });
    }
  }
  return issues;
}

function auditFileAssets(db, dataRoot) {
  if (!hasTable(db, "file_assets")) return [];
  const issues = [];
  const rows = db
    .prepare("SELECT id, relative_path FROM file_assets WHERE relative_path IS NOT NULL")
    .all();

  for (const row of rows) {
    const result = resolveArchivedPath(dataRoot, String(row.relative_path));
    if (!result.ok) {
      issues.push({
        type: "unsafe_file_asset_path",
        table: "file_assets",
        column: "relative_path",
        rowId: String(row.id),
        value: String(row.relative_path),
        message: result.message,
      });
      continue;
    }

    if (!fs.existsSync(result.absolutePath)) {
      issues.push({
        type: "missing_file_asset",
        table: "file_assets",
        column: "relative_path",
        rowId: String(row.id),
        value: String(row.relative_path),
        message: "file_assets.relative_path points to a missing archived file.",
      });
    }
  }
  return issues;
}

function auditLocalFileLinks(db, dataRoot) {
  const issues = [];
  for (const [table, column] of LOCAL_FILE_LINK_COLUMNS) {
    if (!hasTable(db, table) || !hasColumn(db, table, column)) continue;
    const rows = db
      .prepare(
        `SELECT id, ${column} AS link
         FROM ${table}
         WHERE ${column} IS NOT NULL AND ${column} LIKE '${LOCAL_FILE_LINK_PREFIX}%'`,
      )
      .all();

    for (const row of rows) {
      const link = String(row.link);
      const result = resolveArchivedPath(dataRoot, link);
      if (!result.ok) {
        issues.push({
          type: "unsafe_local_file_link",
          table,
          column,
          rowId: String(row.id),
          value: link,
          message: result.message,
        });
        continue;
      }

      if (!fs.existsSync(result.absolutePath)) {
        issues.push({
          type: "missing_local_file_link",
          table,
          column,
          rowId: String(row.id),
          value: link,
          message: `${table}.${column} points to a missing archived file.`,
        });
      }
    }
  }
  return issues;
}

function resolveArchivedPath(dataRoot, linkOrPath) {
  const relativePath = linkOrPath.startsWith(LOCAL_FILE_LINK_PREFIX)
    ? linkOrPath.slice(LOCAL_FILE_LINK_PREFIX.length)
    : linkOrPath;
  const normalizedRelativePath = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const absolutePath = path.resolve(dataRoot, normalizedRelativePath);
  const allowedRoot = path.resolve(dataRoot, "files");

  if (absolutePath !== allowedRoot && !absolutePath.startsWith(`${allowedRoot}${path.sep}`)) {
    return {
      ok: false,
      message: "Archived file path escapes the dataRoot/files directory.",
    };
  }

  return { ok: true, absolutePath };
}

function hasTable(db, table) {
  return Boolean(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(table),
  );
}

function hasColumn(db, table, column) {
  return db
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .some((row) => row.name === column);
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item === "--json") {
      args.json = true;
      continue;
    }
    if (item === "--markdown") {
      args.format = "markdown";
      continue;
    }
    if (item === "--db") {
      args.dbPath = argv[index + 1];
      index += 1;
      continue;
    }
    if (item === "--data-root") {
      args.dataRoot = argv[index + 1];
      index += 1;
      continue;
    }
  }
  return args;
}

function formatAuditReport(report, format = "text") {
  if (format === "json") return JSON.stringify(report, null, 2);
  if (format === "markdown") return formatMarkdownReport(report);

  const lines = [
    `Data audit checked: ${report.dbPath}`,
    `Data root: ${report.dataRoot}`,
    `Issues: ${report.issueCount}`,
  ];
  for (const issue of report.issues) {
    lines.push(
      `- [${issue.type}] ${issue.table}.${issue.column} row=${issue.rowId} value=${issue.value}: ${issue.message}`,
    );
  }
  return lines.join("\n");
}

function formatMarkdownReport(report) {
  const lines = [
    "# Local Data Audit Report",
    "",
    `- Database: \`${escapeMarkdown(report.dbPath)}\``,
    `- Data root: \`${escapeMarkdown(report.dataRoot)}\``,
    `- Checked at: \`${escapeMarkdown(report.checkedAt)}\``,
    `- Issues found: **${report.issueCount}**`,
    "",
  ];

  if (report.issueCount === 0) {
    lines.push("No audit issues found.");
    return lines.join("\n");
  }

  lines.push("## Issue Summary", "");
  lines.push("| Type | Count |");
  lines.push("| --- | ---: |");
  for (const [type, count] of summarizeIssueTypes(report.issues)) {
    lines.push(`| \`${escapeMarkdown(type)}\` | ${count} |`);
  }

  lines.push("", "## Issue Details", "");
  lines.push("| Type | Location | Row | Value | Message | Recommended next action |");
  lines.push("| --- | --- | --- | --- | --- | --- |");
  for (const issue of report.issues) {
    lines.push(
      [
        `\`${escapeMarkdown(issue.type)}\``,
        `\`${escapeMarkdown(`${issue.table}.${issue.column}`)}\``,
        `\`${escapeMarkdown(issue.rowId)}\``,
        `\`${escapeMarkdown(issue.value)}\``,
        escapeMarkdown(issue.message),
        escapeMarkdown(recommendNextAction(issue.type)),
      ].join(" | "),
    );
  }

  return lines.join("\n");
}

function summarizeIssueTypes(issues) {
  const counts = new Map();
  for (const issue of issues) {
    counts.set(issue.type, (counts.get(issue.type) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([left], [right]) => left.localeCompare(right));
}

function recommendNextAction(type) {
  const actions = {
    orphan_matter_reference:
      "Open the referenced row, link it to an existing matter, create the missing matter, or clear the matter reference.",
    missing_file_asset:
      "Restore the archived file from backup or remove the stale file_assets metadata after confirming it is no longer needed.",
    unsafe_file_asset_path:
      "Do not open this path. Replace it with a file re-imported through the archive workflow.",
    missing_local_file_link:
      "Restore the archived file or clear the stale local-file link after checking the source record.",
    unsafe_local_file_link:
      "Do not open this link. Re-import the attachment so the link points under dataRoot/files.",
  };
  return actions[type] ?? "Review the source row and repair the stored reference.";
}

function escapeMarkdown(value) {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

function printReport(report, format) {
  console.log(formatAuditReport(report, format));
}

if (require.main === module) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const report = auditDatabase(args);
    printReport(report, args.json ? "json" : args.format);
    process.exitCode = report.issueCount > 0 ? 1 : 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

module.exports = { auditDatabase, formatAuditReport };
