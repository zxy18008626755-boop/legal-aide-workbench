const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

const sources = {
  fileStore: readSource("src/main/file-store.ts"),
  fileHandlers: readSource("src/main/ipc/file-handlers.ts"),
  apiServer: readSource("src/main/api-server.ts"),
  fileService: readSource("src/renderer/services/file-service.ts"),
  initialSchema: readSource("migrations/0001_initial_schema.sql"),
};

const checks = [
  {
    label: "Imported files are copied under the local files root",
    run: () =>
      expectAll("src/main/file-store.ts", sources.fileStore, [
        [
          /this\.filesRoot\s*=\s*path\.join\(dataRoot,\s*["']files["']\)/,
          "filesRoot must stay under dataRoot/files.",
        ],
        [
          /path\.basename\(originalName\s*\|\|\s*["']imported-file["']\)/,
          "Original filenames must be sanitized with path.basename.",
        ],
        [
          /path\.join\(["']files["'],\s*dateFolder,\s*storedName\)/,
          "Stored relative paths must stay under the files/ prefix.",
        ],
        [
          /path\.join\(this\.dataRoot,\s*relativePath\)/,
          "Target paths must be derived from the data root and relative path.",
        ],
      ]),
  },
  {
    label: "Local file resolution rejects traversal outside dataRoot/files",
    run: () =>
      expectAll("src/main/file-store.ts", sources.fileStore, [
        [
          /linkOrPath\.startsWith\(LOCAL_FILE_LINK_PREFIX\)/,
          "Resolver must accept controlled local-file links.",
        ],
        [
          /path\.resolve\(this\.dataRoot,\s*normalizedRelativePath\)/,
          "Resolver must normalize paths from dataRoot.",
        ],
        [
          /path\.resolve\(this\.filesRoot\)/,
          "Resolver must compare against a normalized files root.",
        ],
        [
          /!absolutePath\.startsWith\(`\$\{allowedRoot\}\$\{path\.sep\}`\)/,
          "Resolver must reject sibling prefix attacks.",
        ],
        [
          /throw new Error\(["']Invalid local file path["']\)/,
          "Traversal attempts must fail closed.",
        ],
      ]),
  },
  {
    label: "Main-process open and reveal always resolve controlled links",
    run: () =>
      expectAll("src/main/ipc/file-handlers.ts", sources.fileHandlers, [
        [/shell\.openPath\(fileStore\.resolve\(linkOrPath\)\)/, "Open must use fileStore.resolve."],
        [
          /shell\.showItemInFolder\(fileStore\.resolve\(linkOrPath\)\)/,
          "Reveal must use fileStore.resolve.",
        ],
        [
          /link:\s*makeLocalFileLink\(stored\.relativePath\)/,
          "Imported file responses must expose local-file links.",
        ],
      ]),
  },
  {
    label: "HTTP file endpoints use tokenized controlled file access",
    run: () => [
      ...expectAll("src/main/api-server.ts", sources.apiServer, [
        [
          /url\.pathname === ["']\/api\/files\/content["']/,
          "File content endpoint must remain explicit.",
        ],
        [
          /sendFile\(response,\s*fileStore\.resolve\(link\),\s*disposition\)/,
          "File content must resolve links through FileStore.",
        ],
        [
          /fileStore\.importFromBuffer\(name,\s*Buffer\.from\(dataBase64,\s*["']base64["']\)\)/,
          "Browser uploads must be copied into FileStore.",
        ],
        [
          /relative_path:\s*stored\.relativePath/,
          "File asset records must store relative paths only.",
        ],
        [
          /link:\s*makeLocalFileLink\(stored\.relativePath\)/,
          "API import responses must expose local-file links.",
        ],
      ]),
      ...expectAll("src/renderer/services/file-service.ts", sources.fileService, [
        [
          /withApiToken\(`\$\{getApiBaseUrl\(\)\}\/api\/files\/content\?\$\{params\.toString\(\)\}`\)/,
          "Renderer content URLs must carry the API token.",
        ],
      ]),
    ],
  },
  {
    label: "File asset schema stores metadata, not binary content",
    run: () => [
      ...expectAll("migrations/0001_initial_schema.sql", sources.initialSchema, [
        [/CREATE TABLE IF NOT EXISTS file_assets/i, "file_assets table must exist."],
        [/relative_path TEXT NOT NULL UNIQUE/i, "file_assets must store relative_path metadata."],
      ]),
      ...rejectAll("migrations/0001_initial_schema.sql", sources.initialSchema, [
        [/\bBLOB\b/i, "Initial schema must not store file blobs."],
        [/\bbase64\b/i, "Initial schema must not store base64 file content."],
      ]),
    ],
  },
];

const failures = [];

for (const check of checks) {
  const issues = check.run();
  if (issues.length > 0) {
    failures.push({ label: check.label, issues });
  }
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`\n${failure.label}`);
    for (const issue of failure.issues) {
      console.error(`- ${issue}`);
    }
  }
  process.exit(1);
}

console.log(`File storage security contracts verified (${checks.length} checks).`);

function expectAll(filePath, source, rules) {
  return rules
    .filter(([pattern]) => !pattern.test(source))
    .map(([, message]) => `${filePath}: ${message}`);
}

function rejectAll(filePath, source, rules) {
  return rules
    .filter(([pattern]) => pattern.test(source))
    .map(([, message]) => `${filePath}: ${message}`);
}

function readSource(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}
