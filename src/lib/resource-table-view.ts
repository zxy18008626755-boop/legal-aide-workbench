export type ResourceTableViewMode = "focus" | "full";

export interface ResourceTableViewStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_RESOURCE_TABLE_VIEW_MODE: ResourceTableViewMode = "focus";
export const RESOURCE_TABLE_VIEW_STORAGE_PREFIX = "legal-aide:resource-table-view:v1" as const;

export function resourceTableViewStorageKey(table: string) {
  return `${RESOURCE_TABLE_VIEW_STORAGE_PREFIX}:${table}`;
}

export function parseResourceTableViewMode(value: unknown): ResourceTableViewMode {
  return value === "full" ? "full" : "focus";
}

function browserStorage(): ResourceTableViewStorage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function readResourceTableViewMode(
  table: string,
  storage: ResourceTableViewStorage | undefined = browserStorage(),
): ResourceTableViewMode {
  try {
    return parseResourceTableViewMode(storage?.getItem(resourceTableViewStorageKey(table)));
  } catch {
    return DEFAULT_RESOURCE_TABLE_VIEW_MODE;
  }
}

export function writeResourceTableViewMode(
  table: string,
  mode: ResourceTableViewMode,
  storage: ResourceTableViewStorage | undefined = browserStorage(),
) {
  try {
    if (!storage) return false;
    storage.setItem(resourceTableViewStorageKey(table), mode);
    return true;
  } catch {
    return false;
  }
}
