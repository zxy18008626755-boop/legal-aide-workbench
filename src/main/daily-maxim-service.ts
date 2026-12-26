import type { DailyMaximsRepository } from "@/db/repositories/daily-maxims-repository";
import { DAILY_MAXIM_FALLBACKS } from "@/main/daily-maxim-fallbacks";
import {
  fingerprintMaxim,
  localDateKey,
  selectFreshVerifiedCandidate,
  type DailyMaximCandidate,
  type VerifiedDailyMaximCandidate,
} from "@/main/daily-maxim-core";
import {
  generateDailyMaximCandidates,
  verifyCandidateWithWikisource,
} from "@/main/daily-maxim-sources";
import type {
  DailyMaximDeliveryMode,
  DailyMaximDraft,
  DailyMaximRecord,
  DailyMaximResponse,
} from "@/shared/types";

interface DailyMaximRepositoryPort {
  getByDate(date: string): DailyMaximRecord | null;
  listRecent(limit?: number): DailyMaximRecord[];
  save(draft: DailyMaximDraft): DailyMaximRecord;
}

interface DailyMaximServiceDeps {
  repository: DailyMaximRepositoryPort;
  now?: () => Date;
  generateCandidates?: (recentTexts?: string[]) => Promise<DailyMaximCandidate[]>;
  verifyCandidate?: (candidate: DailyMaximCandidate) => Promise<VerifiedDailyMaximCandidate | null>;
}

export interface DailyMaximService {
  getToday(): Promise<DailyMaximResponse>;
}

export function createDailyMaximService(deps: DailyMaximServiceDeps): DailyMaximService {
  const now = deps.now ?? (() => new Date());
  const generate = deps.generateCandidates ?? generateDailyMaximCandidates;
  const verify = deps.verifyCandidate ?? verifyCandidateWithWikisource;
  const inFlight = new Map<string, Promise<DailyMaximResponse>>();
  const volatileCache = new Map<string, DailyMaximResponse>();

  const getToday = async () => {
    const date = localDateKey(now());
    const volatile = volatileCache.get(date);
    if (volatile) return volatile;

    let cached: DailyMaximRecord | null = null;
    try {
      cached = deps.repository.getByDate(date);
    } catch {
      // Continue with network/fallback when local storage is unavailable.
    }
    if (cached) {
      const response = toResponse(cached, "cache");
      volatileCache.set(date, response);
      return response;
    }

    const existing = inFlight.get(date);
    if (existing) return existing;
    const request = refresh(date)
      .then((result) => {
        volatileCache.set(date, result);
        return result;
      })
      .finally(() => inFlight.delete(date));
    inFlight.set(date, request);
    return request;
  };

  const refresh = async (date: string) => {
    let history: DailyMaximRecord[] = [];
    try {
      history = deps.repository.listRecent(370);
    } catch {
      // Recent-repeat filtering degrades to the built-in fallback set.
    }
    const recentFingerprints = new Set(history.map((record) => record.text_fingerprint));

    try {
      let candidates = await generate();
      let verified = await verifyBatch(candidates, verify);
      let selected = selectFreshVerifiedCandidate(verified, recentFingerprints);
      if (!selected) {
        candidates = await generate(history.slice(0, 30).map((record) => record.text));
        verified = await verifyBatch(candidates, verify);
        selected = selectFreshVerifiedCandidate(verified, recentFingerprints);
      }
      if (selected) {
        return persistOrRespond({
          display_date: date,
          text: selected.text,
          attribution: selected.attribution,
          source_url: selected.sourceUrl,
          source_kind: "wikisource",
          verification_status: "verified",
          verified_at: now().toISOString(),
          text_fingerprint: fingerprintMaxim(selected.text),
          delivery_mode: "network",
        });
      }
    } catch {
      // A deterministic fallback is persisted below so the day does not retry indefinitely.
    }

    const fallback = chooseFallback(date, recentFingerprints);
    return persistOrRespond({
      display_date: date,
      text: fallback.text,
      attribution: fallback.attribution,
      source_url: null,
      source_kind: "builtin",
      verification_status: "builtin",
      verified_at: null,
      text_fingerprint: fingerprintMaxim(fallback.text),
      delivery_mode: "fallback",
    });
  };

  const persistOrRespond = (draft: DailyMaximDraft): DailyMaximResponse => {
    try {
      return toResponse(deps.repository.save(draft));
    } catch {
      return {
        date: draft.display_date,
        text: draft.text,
        attribution: draft.attribution,
        sourceUrl: draft.source_url,
        verificationStatus: draft.verification_status,
        deliveryMode: draft.delivery_mode,
        verifiedAt: draft.verified_at,
      };
    }
  };

  return { getToday };
}

export function createDefaultDailyMaximService(repository: DailyMaximsRepository) {
  return createDailyMaximService({ repository });
}

async function verifyBatch(
  candidates: DailyMaximCandidate[],
  verify: (candidate: DailyMaximCandidate) => Promise<VerifiedDailyMaximCandidate | null>,
) {
  const results = await Promise.all(
    candidates.slice(0, 5).map(async (candidate) => {
      try {
        return await verify(candidate);
      } catch {
        return null;
      }
    }),
  );
  return results.filter(
    (candidate): candidate is VerifiedDailyMaximCandidate => candidate !== null,
  );
}

function chooseFallback(date: string, recent: Set<string>) {
  const start = Number(date.replaceAll("-", "")) % DAILY_MAXIM_FALLBACKS.length;
  for (let offset = 0; offset < DAILY_MAXIM_FALLBACKS.length; offset += 1) {
    const candidate = DAILY_MAXIM_FALLBACKS[(start + offset) % DAILY_MAXIM_FALLBACKS.length];
    if (!recent.has(fingerprintMaxim(candidate.text))) return candidate;
  }
  return DAILY_MAXIM_FALLBACKS[start];
}

function toResponse(
  record: DailyMaximRecord,
  deliveryMode: DailyMaximDeliveryMode = record.delivery_mode,
): DailyMaximResponse {
  return {
    date: record.display_date,
    text: record.text,
    attribution: record.attribution,
    sourceUrl: record.source_url,
    verificationStatus: record.verification_status,
    deliveryMode,
    verifiedAt: record.verified_at,
  };
}
