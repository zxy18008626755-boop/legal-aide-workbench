const assert = require("node:assert/strict");
const {
  formatElectronNodeSpawnError,
  getElectronNodeLaunchFailureCode,
} = require("./electron-node-diagnostics.cjs");

const error = Object.assign(new Error("spawn EPERM"), { code: "EPERM" });
const output = formatElectronNodeSpawnError(error, {
  electronPath: "C:\\tools\\electron.exe",
  scriptPath: "scripts/verify-repository-smoke.cjs",
});

assert.match(output, /spawn EPERM/);
assert.match(output, /EPERM/);
assert.match(output, /Electron-as-Node/);
assert.match(output, /scripts\/verify-repository-smoke\.cjs/);
assert.match(output, /restricted environment/);
assert.match(output, /normal local permissions/);
assert.equal(getElectronNodeLaunchFailureCode("spawn EPERM\n"), "EPERM");
assert.equal(getElectronNodeLaunchFailureCode("Repository smoke verified:\n"), "");

console.log("Electron Node diagnostics verified.");
