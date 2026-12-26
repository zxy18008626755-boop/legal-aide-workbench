import fs from "node:fs";
import path from "node:path";

let cachedEnv: Record<string, string> | null = null;

export function getLocalEnv() {
  if (cachedEnv) return cachedEnv;

  const envPath = path.join(process.cwd(), ".env");
  cachedEnv = {};

  if (!fs.existsSync(envPath)) {
    return cachedEnv;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    const rawValue = trimmed.slice(separator + 1).trim();
    cachedEnv[key] = rawValue.replace(/^["']|["']$/g, "");
  }

  return cachedEnv;
}

export function readConfigValue(name: string) {
  return process.env[name] || getLocalEnv()[name] || "";
}
