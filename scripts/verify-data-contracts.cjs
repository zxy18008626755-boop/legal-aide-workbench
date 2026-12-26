const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

const constantsSource = readSource("src/shared/constants.ts");
const typesSource = readSource("src/shared/types.ts");
const repositoryIndexSource = readSource("src/db/repositories/index.ts");

const resourceTables = parseStringArray(constantsSource, "RESOURCE_TABLES");
const tableRows = parseInterfaceKeys(typesSource, "TableRows");
const orderBy = parseOrderBy(constantsSource);
const repositoryResources = parseRepositoryResourceKeys(repositoryIndexSource);
const repositoryColumns = parseRepositoryColumns();
const migrationColumns = parseMigrationColumns();

const checks = [
  {
    label: "RESOURCE_TABLES matches shared TableRows",
    issues: compareSets("RESOURCE_TABLES", resourceTables, "TableRows", tableRows),
  },
  {
    label: "RESOURCE_TABLES matches createRepositories resources",
    issues: compareSets(
      "RESOURCE_TABLES",
      resourceTables,
      "createRepositories resources",
      repositoryResources,
    ),
  },
  {
    label: "ORDER_BY covers every resource table and points at real columns",
    issues: [
      ...compareSets("RESOURCE_TABLES", resourceTables, "ORDER_BY", Object.keys(orderBy)),
      ...Object.entries(orderBy).flatMap(([table, column]) => {
        const columns = migrationColumns.get(table);
        if (!columns) return [`ORDER_BY.${table}: table is missing from migrations.`];
        return columns.has(column) ? [] : [`ORDER_BY.${table}: column ${column} is missing.`];
      }),
    ],
  },
  {
    label: "Every resource repository has a table and column contract",
    issues: [
      ...resourceTables.flatMap((table) =>
        repositoryColumns.has(table) ? [] : [`${table}: missing repository columns.`],
      ),
      ...[...repositoryColumns.keys()].flatMap((table) =>
        resourceTables.includes(table) ? [] : [`${table}: repository is not in RESOURCE_TABLES.`],
      ),
    ],
  },
  {
    label: "Repository columns exist in migrations",
    issues: [...repositoryColumns.entries()].flatMap(([table, columns]) => {
      const migratedColumns = migrationColumns.get(table);
      if (!migratedColumns) return [`${table}: missing table in migrations.`];
      return columns
        .filter((column) => !migratedColumns.has(column))
        .map((column) => `${table}.${column}: repository column is missing from migrations.`);
    }),
  },
  {
    label: "Resource migration tables are represented by repositories",
    issues: resourceTables.flatMap((table) =>
      migrationColumns.has(table) ? [] : [`${table}: missing migration table.`],
    ),
  },
];

const failures = checks.filter((check) => check.issues.length > 0);
if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`\n${failure.label}`);
    for (const issue of failure.issues) {
      console.error(`- ${issue}`);
    }
  }
  process.exit(1);
}

console.log(`Data contracts verified (${checks.length} checks).`);
console.log(`- resource tables: ${resourceTables.length}`);
console.log(`- repository contracts: ${repositoryColumns.size}`);
console.log(`- migrated tables: ${migrationColumns.size}`);

function parseStringArray(source, exportName) {
  const match = source.match(new RegExp(`export const ${exportName}[^=]*= \\[([\\s\\S]*?)\\];`));
  if (!match) throw new Error(`Could not find ${exportName}.`);
  return [...match[1].matchAll(/"([^"]+)"/g)].map((item) => item[1]);
}

function parseInterfaceKeys(source, interfaceName) {
  const match = source.match(new RegExp(`export interface ${interfaceName} \\{([\\s\\S]*?)\\n\\}`));
  if (!match) throw new Error(`Could not find interface ${interfaceName}.`);
  return [...match[1].matchAll(/^\s*([A-Za-z_][\w]*):/gm)].map((item) => item[1]);
}

function parseOrderBy(source) {
  const match = source.match(/export const ORDER_BY:[\s\S]*?= \{([\s\S]*?)\n\};/);
  if (!match) throw new Error("Could not find ORDER_BY.");
  return Object.fromEntries(
    [...match[1].matchAll(/^\s*([A-Za-z_][\w]*):\s*\{\s*column:\s*"([^"]+)"/gm)].map((item) => [
      item[1],
      item[2],
    ]),
  );
}

function parseRepositoryResourceKeys(source) {
  const match = source.match(/const resources = \{([\s\S]*?)\n  \};/);
  if (!match) throw new Error("Could not find createRepositories resources.");
  return [...match[1].matchAll(/^\s*([A-Za-z_][\w]*):/gm)].map((item) => item[1]);
}

function parseRepositoryColumns() {
  const contracts = new Map();
  const repositoryDir = path.join(root, "src/db/repositories");
  for (const entry of fs.readdirSync(repositoryDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".ts")) continue;
    const source = fs.readFileSync(path.join(repositoryDir, entry.name), "utf8");
    for (const match of source.matchAll(/table:\s*"([^"]+)"[\s\S]*?columns:\s*\[([\s\S]*?)\]/g)) {
      contracts.set(
        match[1],
        [...match[2].matchAll(/"([^"]+)"/g)].map((item) => item[1]),
      );
    }
  }
  return contracts;
}

function parseMigrationColumns() {
  const tables = new Map();
  const migrationDir = path.join(root, "migrations");
  const migrationFiles = fs
    .readdirSync(migrationDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();

  for (const fileName of migrationFiles) {
    const source = fs.readFileSync(path.join(migrationDir, fileName), "utf8");
    for (const match of source.matchAll(
      /CREATE TABLE IF NOT EXISTS\s+([A-Za-z_][\w]*)\s*\(([\s\S]*?)\);/gi,
    )) {
      const table = match[1];
      const columns = tables.get(table) ?? new Set();
      for (const column of parseCreateTableColumns(match[2])) {
        columns.add(column);
      }
      tables.set(table, columns);
    }

    for (const match of source.matchAll(
      /ALTER TABLE\s+([A-Za-z_][\w]*)\s+ADD COLUMN\s+([A-Za-z_][\w]*)/gi,
    )) {
      const table = match[1];
      const columns = tables.get(table) ?? new Set();
      columns.add(match[2]);
      tables.set(table, columns);
    }
  }

  return tables;
}

function parseCreateTableColumns(body) {
  const skipPrefixes = new Set(["PRIMARY", "FOREIGN", "UNIQUE", "CHECK", "CONSTRAINT"]);
  return body
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/,$/, ""))
    .filter(Boolean)
    .flatMap((line) => {
      const match = line.match(/^"?([A-Za-z_][\w]*)"?\s+/);
      if (!match || skipPrefixes.has(match[1].toUpperCase())) return [];
      return [match[1]];
    });
}

function compareSets(leftLabel, leftItems, rightLabel, rightItems) {
  const left = new Set(leftItems);
  const right = new Set(rightItems);
  return [
    ...leftItems
      .filter((item) => !right.has(item))
      .map((item) => `${item}: in ${leftLabel}, missing from ${rightLabel}.`),
    ...rightItems
      .filter((item) => !left.has(item))
      .map((item) => `${item}: in ${rightLabel}, missing from ${leftLabel}.`),
  ];
}

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}
