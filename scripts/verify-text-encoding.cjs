const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const scanTargets = ["src", "scripts", "migrations", "PROJECT_RULES.md", "package.json"];
const ignoredDirs = new Set([
  ".git",
  "node_modules",
  "out",
  "dist",
  "build",
  ".tmp-repository-smoke",
]);
const textExtensions = new Set([".cjs", ".css", ".html", ".json", ".md", ".sql", ".ts", ".tsx"]);

const suspiciousPatterns = [
  { pattern: /\uFFFD/, message: "contains Unicode replacement characters" },
  { pattern: /(?:Ã.|Â.|â€™|â€œ|â€|å|æ|ç|è|é|ä|ö|ü){3,}/, message: "looks like latin mojibake" },
  {
    pattern:
      /(?:鏁|妫|寰|杩|楂|涓|浣|绫|瀛|绂|钀|褰|鎺|璇|浜|甯|鍥|鐞|骞|搴|绋|獙|姘|鍒|妗|浠|欢|宸|呮|彂|鐢){3,}/,
    message: "looks like Chinese mojibake",
  },
];

const issues = [];
for (const target of scanTargets) {
  const absolutePath = path.join(root, target);
  if (!fs.existsSync(absolutePath)) continue;
  scanPath(absolutePath);
}

if (issues.length > 0) {
  for (const issue of issues) {
    console.error(`- ${issue}`);
  }
  process.exit(1);
}

console.log("Text encoding verified.");

function scanPath(absolutePath) {
  const stat = fs.statSync(absolutePath);
  if (stat.isDirectory()) {
    if (ignoredDirs.has(path.basename(absolutePath))) return;
    for (const entry of fs.readdirSync(absolutePath)) {
      scanPath(path.join(absolutePath, entry));
    }
    return;
  }

  if (!textExtensions.has(path.extname(absolutePath))) return;

  const buffer = fs.readFileSync(absolutePath);
  const relativePath = toPosix(path.relative(root, absolutePath));
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    issues.push(`${relativePath}: contains a UTF-8 BOM`);
  }

  const source = buffer.toString("utf8");
  for (const { pattern, message } of suspiciousPatterns) {
    if (pattern.test(source)) {
      issues.push(`${relativePath}: ${message}`);
    }
  }
}

function toPosix(value) {
  return value.replace(/\\/g, "/");
}
