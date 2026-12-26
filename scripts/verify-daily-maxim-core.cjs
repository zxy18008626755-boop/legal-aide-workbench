const path = require("node:path");
const { pathToFileURL } = require("node:url");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  const moduleUrl = pathToFileURL(path.resolve(__dirname, "../src/main/daily-maxim-core.ts")).href;
  const core = await import(`${moduleUrl}?v=${Date.now()}`);
  const parsed = core.parseDailyMaximCandidates(`\`\`\`json
    [{"text":"法不阿贵，绳不挠曲。","attribution":"《韩非子·有度》","source":"韩非子/有度"}]
  \`\`\``);

  assert(parsed.length === 1, "JSON fence parsing failed.");
  assert(
    core.normalizeMaximText("“法 不阿贵，绳不挠曲。”") === "法不阿贵绳不挠曲",
    "Normalization failed.",
  );
  assert(core.fingerprintMaxim(parsed[0].text).length === 64, "Fingerprint must be SHA-256 hex.");
  assert(
    core.localDateKey(new Date(2026, 6, 16, 23, 59)) === "2026-07-16",
    "Local date key failed.",
  );

  const selected = core.selectFreshVerifiedCandidate(
    [
      { ...parsed[0], sourceUrl: "https://zh.wikisource.org/wiki/a" },
      {
        text: "徒善不足以为政，徒法不能以自行。",
        attribution: "《孟子·离娄上》",
        source: "孟子/离娄上",
        sourceUrl: "https://zh.wikisource.org/wiki/b",
      },
    ],
    new Set([core.fingerprintMaxim(parsed[0].text)]),
  );
  assert(selected?.text.startsWith("徒善不足"), "Recent duplicate exclusion failed.");
  assert(
    core.parseDailyMaximCandidates("not json").length === 0,
    "Invalid model text must be rejected.",
  );
  console.log("Daily maxim core contract passed.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
