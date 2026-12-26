const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const rendererDir = path.join(root, "out", "renderer");
const assetsDir = path.join(rendererDir, "assets");
const indexHtmlPath = path.join(rendererDir, "index.html");
const maxEntryBytes = 1_000_000;
const expectedLazyChunks = ["ai-", "agent-fees-", "case-overview-", "todos-"];

if (!fs.existsSync(indexHtmlPath) || !fs.existsSync(assetsDir)) {
  throw new Error("Renderer build output was not found. Run `npm run build` first.");
}

const assets = fs.readdirSync(assetsDir).filter((name) => name.endsWith(".js"));
const indexHtml = fs.readFileSync(indexHtmlPath, "utf8");
const entryMatch = indexHtml.match(/<script[^>]+src="\.\/assets\/([^"]+\.js)"/);

if (!entryMatch) {
  throw new Error("Could not find the renderer entry script in out/renderer/index.html.");
}

const entryName = entryMatch[1];
const entryPath = path.join(assetsDir, entryName);
const entrySize = fs.statSync(entryPath).size;

if (entrySize > maxEntryBytes) {
  throw new Error(
    `Renderer entry chunk is ${formatBytes(entrySize)}, above the ${formatBytes(maxEntryBytes)} budget.`,
  );
}

const missingLazyChunks = expectedLazyChunks.filter(
  (prefix) => !assets.some((name) => name.startsWith(prefix)),
);

if (missingLazyChunks.length > 0) {
  throw new Error(`Missing expected lazy route chunks: ${missingLazyChunks.join(", ")}`);
}

console.log(`Renderer entry chunk: ${entryName} (${formatBytes(entrySize)}).`);
console.log(`Renderer JS chunks: ${assets.length}.`);
console.log(`Verified lazy route chunks: ${expectedLazyChunks.join(", ")}`);

function formatBytes(value) {
  return `${(value / 1024).toFixed(1)} KiB`;
}
