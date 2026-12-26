const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const mainBundlePath = path.join(root, "out", "main", "index.js");
const rendererAssetsDir = path.join(root, "out", "renderer", "assets");

if (!fs.existsSync(mainBundlePath) || !fs.existsSync(rendererAssetsDir)) {
  throw new Error("Build output was not found. Run `npm run build` first.");
}

const mainBundle = fs.readFileSync(mainBundlePath, "utf8");
const rendererBundle = readRendererJavaScript();

const mainContracts = [
  ["main generates an API token", "const apiToken = randomUUID()"],
  ["main injects apiToken into renderer URL", 'searchParams.set("apiToken"'],
  ["main validates token with timingSafeEqual", "timingSafeEqual(actual, expected)"],
  ["main requires the API token header", 'x-legal-aide-api-token"'],
  ["main no longer allows wildcard CORS", 'Access-Control-Allow-Origin", origin'],
  ["main auto-hides the desktop menu bar", "autoHideMenuBar: true"],
];

const rendererContracts = [
  ["renderer sends token header", "X-Legal-Aide-Api-Token"],
  ["renderer stores apiToken from launch URL", 'params.get("apiToken")'],
  ["renderer adds token to file URLs", 'searchParams.set("apiToken"'],
];

const forbiddenMainContracts = [
  ["main does not delete the application menu", "setApplicationMenu(null)"],
];

assertContracts(mainBundle, mainContracts);
assertForbiddenContracts(mainBundle, forbiddenMainContracts);
assertContracts(rendererBundle, rendererContracts);

console.log("Runtime contracts verified:");
console.log("- local API token is generated, injected, and checked in the built main process");
console.log("- renderer requests and file URLs carry the injected API token");
console.log("- CORS no longer uses a wildcard origin in the built API server");
console.log("- desktop menu stays available for shortcuts while the bar auto-hides");

function readRendererJavaScript() {
  return fs
    .readdirSync(rendererAssetsDir)
    .filter((name) => name.endsWith(".js"))
    .map((name) => fs.readFileSync(path.join(rendererAssetsDir, name), "utf8"))
    .join("\n");
}

function assertContracts(source, contracts) {
  const missing = contracts.filter(([, needle]) => !source.includes(needle));
  if (missing.length === 0) return;

  throw new Error(
    `Missing runtime contract markers:\n${missing.map(([label]) => `- ${label}`).join("\n")}`,
  );
}

function assertForbiddenContracts(source, contracts) {
  const present = contracts.filter(([, needle]) => source.includes(needle));
  if (present.length === 0) return;

  throw new Error(
    `Forbidden runtime contract markers:\n${present.map(([label]) => `- ${label}`).join("\n")}`,
  );
}
