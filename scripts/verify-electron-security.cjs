const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const mainPath = path.join(root, "src/main/main.ts");
const preloadPath = path.join(root, "src/main/preload.ts");
const sharedTypesPath = path.join(root, "src/shared/types.ts");
const backupHandlersPath = path.join(root, "src/main/ipc/backup-handlers.ts");
const backupServicePath = path.join(root, "src/main/backup-service.ts");

const checks = [
  {
    label: "BrowserWindow keeps contextIsolation enabled",
    run: () => expectPattern(mainPath, /contextIsolation:\s*true\b/),
  },
  {
    label: "BrowserWindow keeps Node integration disabled",
    run: () => expectPattern(mainPath, /nodeIntegration:\s*false\b/),
  },
  {
    label: "BrowserWindow does not opt into unsafe web preferences",
    run: () =>
      rejectPatterns(mainPath, [
        [/webSecurity:\s*false\b/, "webSecurity must not be disabled."],
        [/allowRunningInsecureContent:\s*true\b/, "Insecure mixed content must not be allowed."],
        [/enableRemoteModule:\s*true\b/, "Electron remote module must not be enabled."],
        [/nodeIntegrationInWorker:\s*true\b/, "Worker Node integration must not be enabled."],
        [/nodeIntegrationInSubFrames:\s*true\b/, "Subframe Node integration must not be enabled."],
      ]),
  },
  {
    label: "Preload exposes only the legalAide bridge",
    run: () => {
      const source = readFile(preloadPath);
      const exposes = [
        ...source.matchAll(/contextBridge\.exposeInMainWorld\(\s*["']([^"']+)["']/g),
      ].map((match) => match[1]);
      if (exposes.length !== 1 || exposes[0] !== "legalAide") {
        return [
          `src/main/preload.ts: expected a single contextBridge exposure named legalAide, found ${exposes.join(", ") || "none"}.`,
        ];
      }
      return [];
    },
  },
  {
    label: "Preload does not expose broad IPC primitives",
    run: () =>
      rejectPatterns(preloadPath, [
        [/\bipcRenderer\.send\b/, "Use invoke-only request/response handlers."],
        [/\bipcRenderer\.sendSync\b/, "Synchronous IPC must not be exposed to renderer code."],
        [/\bipcRenderer\.on\b/, "Do not expose raw IPC event subscriptions through preload."],
        [/\bipcRenderer\.once\b/, "Do not expose raw IPC event subscriptions through preload."],
        [/\bipcRenderer\.postMessage\b/, "Do not expose raw IPC message channels through preload."],
      ]),
  },
  {
    label: "Preload backup bridge uses exactly create/status/reveal and their fixed channels",
    run: () => inspectExactBackupContract(readFile(preloadPath)),
  },
  {
    label: "Exact backup bridge detector rejects a fourth method and channel",
    run: () => {
      const sourceWithFourthMethod = readFile(preloadPath).replace(
        /(?=\n\s*},\s*\n};)/,
        '\n    debug: () => ipcRenderer.invoke("backup:debug"),',
      );
      const issues = inspectExactBackupContract(sourceWithFourthMethod);
      return issues.length > 0
        ? []
        : [
            "scripts/verify-electron-security.cjs: a synthetic fourth backup method/channel was accepted.",
          ];
    },
  },
  {
    label: "Renderer backup API does not expose backup state or filesystem primitives",
    run: () =>
      rejectPatterns(readLegalAideApiDeclaration(), [
        [
          /\bdestinationRoot\b/,
          "The renderer bridge must not choose an unchecked destination path.",
        ],
        [/\breadFile\b/, "The renderer bridge must not expose generic file reads."],
        [/\bwriteFile\b/, "The renderer bridge must not expose generic file writes."],
        [/\bcopyFile\b/, "The renderer bridge must not expose generic file copies."],
        [/\bappendFile\b/, "The renderer bridge must not expose generic file appends."],
        [/\bmkdir\b/, "The renderer bridge must not expose generic directory creation."],
        [/\breaddir\b/, "The renderer bridge must not expose generic directory reads."],
        [/\brename\b/, "The renderer bridge must not expose generic file moves."],
        [/\brm\b/, "The renderer bridge must not expose generic file deletion."],
        [/\bstat\b/, "The renderer bridge must not expose generic file inspection."],
        [/\brealpath\b/, "The renderer bridge must not expose generic path resolution."],
        [/\bunlink\b/, "The renderer bridge must not expose generic file deletion."],
        [/\bremember\b/, "The renderer bridge must not expose backup state writes."],
        [/\bwriteReceipt\b/, "The renderer bridge must not expose backup receipt writes."],
        [/\breceiptPath\b/, "The renderer bridge must not expose backup receipt paths."],
        [/\bbackup-state\b/, "The renderer bridge must not expose backup state storage."],
      ]),
  },
  {
    label: "Application shutdown stops the API before closing the database",
    run: () =>
      expectPattern(mainPath, /await apiServer\?\.close\(\);[\s\S]{0,400}database\?\.close\(\)/),
  },
  {
    label: "External windows are denied and source links use the HTTPS allowlist",
    run: () => [
      ...expectPattern(
        mainPath,
        /setWindowOpenHandler\(\(\{ url \}\) => \{[\s\S]{0,500}isAllowedExternalSource\(url\)[\s\S]{0,300}shell\.openExternal\(url\)[\s\S]{0,300}return \{ action: "deny" \}/,
      ),
      ...expectPattern(
        mainPath,
        /target\.protocol === "https:"[\s\S]{0,300}target\.hostname === "zh\.wikisource\.org"[\s\S]{0,300}target\.pathname\.startsWith\("\/wiki\/"\)/,
      ),
    ],
  },
  {
    label: "External source allowlist permits official notices and rejects disguised origins",
    run: () => {
      const source = readFile(mainPath);
      const functionSource = source.slice(
        source.indexOf("function isAllowedExternalSource("),
        source.indexOf("function createWindow("),
      );
      const ts = require("typescript");
      const js = ts.transpileModule(functionSource, {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
      }).outputText;
      const accepts = require("node:vm").runInNewContext(js + "; isAllowedExternalSource", { URL });
      const allowed = [
        "https://zh.wikisource.org/wiki/韩非子",
        "https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm",
        "https://big5.www.gov.cn/gate/big5/www.gov.cn/zhengce/",
      ];
      const denied = [
        "http://www.gov.cn/notice",
        "https://www.gov.cn.evil.example/",
        "https://user:pass@www.gov.cn/",
        "https://www.gov.cn:8443/",
        "https://evil.example/",
        "https://zh.wikisource.org/w/api.php",
        "javascript:alert(1)",
        "file:///C:/Windows/system.ini",
      ];
      return [
        ...allowed.filter((url) => !accepts(url)),
        ...denied.filter((url) => accepts(url)),
      ].map((url) => "Unexpected external URL decision: " + url);
    },
  },
  {
    label: "Backup request lock is acquired before the directory picker opens",
    run: () =>
      expectPattern(
        backupHandlersPath,
        /ipcMain\.handle\("backup:create"[\s\S]{0,300}backupInProgress = true;[\s\S]{0,300}dialog\.showOpenDialog/,
      ),
  },
  {
    label: "Backup status is available through a fixed IPC channel",
    run: () => expectPattern(backupHandlersPath, /ipcMain\.handle\("backup:status"/),
  },
  {
    label: "Persisted backup reveal requires trusted manifest resolution",
    run: () => expectPattern(backupHandlersPath, /resolveRevealableManifest\(backupPath\)/),
  },
  {
    label: "Current-run backup reveal requires full-result manifest verification",
    run: () => [
      ...expectPattern(backupHandlersPath, /lastSuccessfulBackupResult/),
      ...expectPattern(
        backupHandlersPath,
        /resolveVerifiedResultManifest\(lastSuccessfulBackupResult\)/,
      ),
    ],
  },
  {
    label: "Backup safety checks compare canonical filesystem paths",
    run: () => [
      ...expectPattern(
        backupServicePath,
        /destinationPath = await fs\.promises\.realpath\(requestedDestinationPath\)/,
      ),
      ...expectPattern(
        backupServicePath,
        /canonicalSourceArchivePath = await realpathIfExists\(sourceArchivePath\)/,
      ),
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

console.log(`Electron security contracts verified (${checks.length} checks).`);

function expectPattern(filePath, pattern) {
  const source = readFile(filePath);
  if (pattern.test(source)) return [];
  return [`${toPosix(path.relative(root, filePath))}: expected ${pattern}.`];
}

function rejectPatterns(filePath, rules) {
  const source =
    typeof filePath === "string" && filePath.includes("\n") ? filePath : readFile(filePath);
  const relativePath =
    filePath === sharedTypesPath ? toPosix(path.relative(root, filePath)) : "src/shared/types.ts";
  return rules
    .filter(([pattern]) => pattern.test(source))
    .map(([, message]) => `${relativePath}: ${message}`);
}

function readLegalAideApiDeclaration() {
  const source = readFile(sharedTypesPath);
  const declaration = source.match(/export interface LegalAideApi\s*\{[\s\S]*?\n\}/);
  if (!declaration) {
    throw new Error("src/shared/types.ts: LegalAideApi declaration is missing.");
  }
  return declaration[0];
}

function inspectExactBackupContract(source) {
  const backupObject = source.match(/\bbackup\s*:\s*\{([\s\S]*?)\n\s*},\s*\n};/);
  if (!backupObject) return ["src/main/preload.ts: backup bridge object is missing."];

  const body = backupObject[1];
  const methods = [...body.matchAll(/^\s*([A-Za-z_$][\w$]*)\s*:/gm)].map((match) => match[1]);
  const channels = [...body.matchAll(/ipcRenderer\.invoke\(\s*["']([^"']+)["']/g)].map(
    (match) => match[1],
  );
  const expectedMethods = ["create", "status", "reveal"];
  const expectedChannels = ["backup:create", "backup:status", "backup:reveal"];
  const issues = [];

  if (methods.join("\n") !== expectedMethods.join("\n")) {
    issues.push(
      `src/main/preload.ts: expected backup methods ${expectedMethods.join(", ")}; found ${methods.join(", ") || "none"}.`,
    );
  }
  if (channels.join("\n") !== expectedChannels.join("\n")) {
    issues.push(
      `src/main/preload.ts: expected backup channels ${expectedChannels.join(", ")}; found ${channels.join(", ") || "none"}.`,
    );
  }
  if (!/ipcRenderer\.invoke\(\s*["']backup:reveal["']\s*,\s*backupPath\s*\)/.test(body)) {
    issues.push("src/main/preload.ts: backup reveal must pass only backupPath.");
  }
  return issues;
}

function readFile(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function toPosix(value) {
  return value.replace(/\\/g, "/");
}
