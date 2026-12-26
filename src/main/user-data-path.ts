import path from "node:path";

export const STABLE_USER_DATA_DIR_NAME = "legal-aide-workbench-local";

export function resolveStableUserDataPath(appDataRoot: string) {
  return path.join(appDataRoot, STABLE_USER_DATA_DIR_NAME);
}
