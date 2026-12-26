export const RECENT_MATTERS_STORAGE_KEY = "legalAideRecentMatters.v1";
export const RECENT_MATTERS_VERSION = 1 as const;
export const RECENT_MATTERS_CAPACITY = 10;
export const RECENT_MATTERS_HOME_LIMIT = 3;

export interface RecentMatterVisit {
  matterId: string;
  lastVisitedAt: string;
}

export interface StorageReader {
  getItem(key: string): string | null;
}

export interface StorageWriter extends StorageReader {
  setItem(key: string, value: string): void;
}

interface RecentMatterEnvelope {
  version: typeof RECENT_MATTERS_VERSION;
  visits: RecentMatterVisit[];
}

interface RecentMatterSource {
  id: string;
  name: string;
  type: string;
  stage: string | null;
}

export function parseRecentMatterVisits(raw: string | null): RecentMatterVisit[] {
  if (typeof raw !== "string") return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecentMatterEnvelope(parsed)) return [];
    return parsed.visits.map((visit) => normalizeVisit(visit)!);
  } catch {
    return [];
  }
}

export function updateRecentMatterVisits(
  current: readonly RecentMatterVisit[],
  visit: RecentMatterVisit,
): RecentMatterVisit[] {
  const candidates = [visit, ...current]
    .map((item) => normalizeVisit(item))
    .filter((item): item is RecentMatterVisit => item !== null);
  const seenMatterIds = new Set<string>();

  return candidates
    .filter((item) => {
      if (seenMatterIds.has(item.matterId)) return false;
      seenMatterIds.add(item.matterId);
      return true;
    })
    .map((item, index) => ({ item, index }))
    .sort(
      (left, right) =>
        Date.parse(right.item.lastVisitedAt) - Date.parse(left.item.lastVisitedAt) ||
        left.index - right.index,
    )
    .slice(0, RECENT_MATTERS_CAPACITY)
    .map(({ item }) => item);
}

export function readRecentMatterVisits(storage?: StorageReader): RecentMatterVisit[] {
  try {
    const reader = storage ?? getDefaultStorage();
    return reader ? parseRecentMatterVisits(reader.getItem(RECENT_MATTERS_STORAGE_KEY)) : [];
  } catch {
    return [];
  }
}

export function recordRecentMatterVisit(
  matterId: string,
  options: { storage?: StorageWriter; at?: string } = {},
): void {
  const visit = normalizeVisit({
    matterId,
    lastVisitedAt: options.at ?? new Date().toISOString(),
  });
  if (!visit) return;

  try {
    const storage = options.storage ?? getDefaultStorage();
    if (!storage) return;
    const visits = updateRecentMatterVisits(readRecentMatterVisits(storage), visit);
    const envelope: RecentMatterEnvelope = { version: RECENT_MATTERS_VERSION, visits };
    storage.setItem(RECENT_MATTERS_STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // Recent history is optional and must not disrupt case navigation.
  }
}

export function selectRecentMatterItems(
  visits: readonly RecentMatterVisit[],
  matters: readonly RecentMatterSource[],
): Array<{
  id: string;
  name: string;
  type: string;
  stage: string | null;
  lastVisitedAt: string;
  href: string;
}> {
  const mattersById = new Map(matters.map((matter) => [matter.id, matter]));
  const seenMatterIds = new Set<string>();
  const items: Array<{
    id: string;
    name: string;
    type: string;
    stage: string | null;
    lastVisitedAt: string;
    href: string;
  }> = [];

  for (const item of visits) {
    const visit = normalizeVisit(item);
    if (!visit || seenMatterIds.has(visit.matterId)) continue;
    seenMatterIds.add(visit.matterId);
    const matter = mattersById.get(visit.matterId);
    if (!matter) continue;
    items.push({
      id: matter.id,
      name: matter.name,
      type: matter.type,
      stage: matter.stage,
      lastVisitedAt: visit.lastVisitedAt,
      href: `/case-overview?${new URLSearchParams({ matterId: matter.id }).toString()}`,
    });
    if (items.length === RECENT_MATTERS_HOME_LIMIT) break;
  }

  return items;
}

function isRecentMatterEnvelope(value: unknown): value is RecentMatterEnvelope {
  return (
    !!value &&
    typeof value === "object" &&
    (value as RecentMatterEnvelope).version === RECENT_MATTERS_VERSION &&
    Array.isArray((value as RecentMatterEnvelope).visits) &&
    (value as RecentMatterEnvelope).visits.every((visit) => normalizeVisit(visit) !== null)
  );
}

function normalizeVisit(value: unknown): RecentMatterVisit | null {
  if (!value || typeof value !== "object") return null;
  const { matterId, lastVisitedAt } = value as RecentMatterVisit;
  const trimmedMatterId = typeof matterId === "string" ? matterId.trim() : "";
  if (
    !trimmedMatterId ||
    typeof lastVisitedAt !== "string" ||
    !Number.isFinite(Date.parse(lastVisitedAt))
  ) {
    return null;
  }
  return { matterId: trimmedMatterId, lastVisitedAt };
}

function getDefaultStorage(): StorageWriter | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
