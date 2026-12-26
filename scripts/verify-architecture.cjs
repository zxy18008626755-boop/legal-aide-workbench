const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const packageJsonPath = path.join(root, "package.json");

const checks = [
  {
    label: "No cloud or SSR dependencies",
    run: checkPackageDependencies,
  },
  {
    label: "Routes, components, and hooks do not contain SQL",
    run: () =>
      checkFiles(
        ["src/routes", "src/components", "src/hooks"],
        [
          {
            pattern:
              /\b(SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE)\b/i,
            message: "SQL must live in src/db/repositories or migrations.",
          },
        ],
      ),
  },
  {
    label: "Renderer code does not import Node, Electron, or SQLite",
    run: () =>
      checkFiles(
        ["src/routes", "src/components", "src/hooks", "src/renderer"],
        [
          { pattern: /\bipcRenderer\b/, message: "IPC access must go through preload/services." },
          {
            pattern: /from\s+["']electron["']/,
            message: "Electron imports are main/preload only.",
          },
          {
            pattern: /require\(["']electron["']\)/,
            message: "Electron imports are main/preload only.",
          },
          { pattern: /from\s+["']node:/, message: "Node imports are main/preload only." },
          { pattern: /require\(["']node:/, message: "Node imports are main/preload only." },
          { pattern: /\bbetter-sqlite3\b/, message: "SQLite access must go through repositories." },
        ],
      ),
  },
  {
    label: "Routes, components, and hooks use service wrappers",
    run: () =>
      checkFiles(
        ["src/routes", "src/components", "src/hooks"],
        [
          {
            pattern: /\bwindow\.legalAide\b/,
            message: "Use src/renderer/services wrappers instead of window.legalAide.",
          },
        ],
      ),
  },
  {
    label: "Renderer code does not hold AI API keys",
    run: () =>
      checkFiles(
        ["src/routes", "src/components", "src/hooks", "src/renderer"],
        [{ pattern: /\bAI_API_KEY\b/, message: "AI API keys must only be read by the backend." }],
      ),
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

console.log(`Architecture contracts verified (${checks.length} checks).`);

function checkPackageDependencies() {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
  const dependencies = {
    ...(packageJson.dependencies ?? {}),
    ...(packageJson.devDependencies ?? {}),
  };
  const banned = Object.keys(dependencies).filter(
    (name) => name.startsWith("@supabase/") || name === "@tanstack/react-start",
  );

  return banned.map((name) => `${name} is not allowed in this local Electron build.`);
}

function checkFiles(relativeDirs, rules) {
  const issues = [];
  for (const relativeDir of relativeDirs) {
    const dir = path.join(root, relativeDir);
    if (!fs.existsSync(dir)) continue;

    for (const filePath of walk(dir)) {
      if (!/\.(ts|tsx)$/.test(filePath)) continue;
      const source = fs.readFileSync(filePath, "utf8");
      for (const rule of rules) {
        const match = source.match(rule.pattern);
        if (match) {
          issues.push(`${toPosix(path.relative(root, filePath))}: ${rule.message}`);
        }
      }
    }
  }
  return issues;
}

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const filePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(filePath);
    } else if (entry.isFile()) {
      yield filePath;
    }
  }
}

function toPosix(value) {
  return value.replace(/\\/g, "/");
}
