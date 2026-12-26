function formatElectronNodeSpawnError(error, context) {
  const code = typeof error.code === "string" ? error.code : "";
  const message = error.message || String(error);
  const lines = [
    message,
    "",
    "Electron-as-Node launch failed before the target verifier could run.",
    `Target script: ${context.scriptPath}`,
    `Electron binary: ${context.electronPath || "(unknown)"}`,
  ];

  if (["EPERM", "EACCES", "ENOENT"].includes(code)) {
    lines.push(
      "",
      `Launch error code: ${code}`,
      "This usually points to a restricted environment, missing binary, or OS permission boundary.",
      "If you are running inside a sandbox, rerun the same npm verifier with normal local permissions for the authoritative result.",
    );
  }

  return lines.join("\n");
}

function getElectronNodeLaunchFailureCode(output) {
  const match = output.trim().match(/^spawn\s+(EPERM|EACCES|ENOENT)$/);
  return match?.[1] ?? "";
}

module.exports = {
  formatElectronNodeSpawnError,
  getElectronNodeLaunchFailureCode,
};
