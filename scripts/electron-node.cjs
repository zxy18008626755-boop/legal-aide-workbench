const { spawnSync } = require("node:child_process");
const path = require("node:path");
const {
  formatElectronNodeSpawnError,
  getElectronNodeLaunchFailureCode,
} = require("./electron-node-diagnostics.cjs");

const electronPath = require("electron");
const [, , scriptPath, ...args] = process.argv;

if (!scriptPath) {
  console.error("Usage: node scripts/electron-node.cjs <script> [...args]");
  process.exit(1);
}

const result = spawnSync(electronPath, [path.resolve(scriptPath), ...args], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    ELECTRON_RUN_AS_NODE: "1",
  },
  encoding: "utf8",
  stdio: "pipe",
});

if (result.error) {
  console.error(
    formatElectronNodeSpawnError(result.error, {
      electronPath,
      scriptPath,
    }),
  );
  process.exit(1);
}

const stdout = result.stdout || "";
const stderr = result.stderr || "";
const launchFailureCode = getElectronNodeLaunchFailureCode(`${stdout}\n${stderr}`);

if (launchFailureCode) {
  const error = Object.assign(new Error(`spawn ${launchFailureCode}`), {
    code: launchFailureCode,
  });
  console.error(
    formatElectronNodeSpawnError(error, {
      electronPath,
      scriptPath,
    }),
  );
  process.exit(1);
}

if (stdout) {
  process.stdout.write(stdout);
}

if (stderr) {
  process.stderr.write(stderr);
}

process.exit(result.status ?? 1);
