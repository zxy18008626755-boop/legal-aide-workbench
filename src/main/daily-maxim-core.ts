import { createHash } from "node:crypto";

export interface DailyMaximCandidate {
  text: string;
  attribution: string;
  source: string;
}

export interface VerifiedDailyMaximCandidate extends DailyMaximCandidate {
  sourceUrl: string;
}

export function normalizeMaximText(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[\s“”‘’「」『』《》〈〉，。！？；：、,.!?;:'"()（）【】—–-]/g, "")
    .replace(/\[|\]/g, "")
    .toLowerCase();
}

export function fingerprintMaxim(value: string) {
  return createHash("sha256").update(normalizeMaximText(value), "utf8").digest("hex");
}

export function localDateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function parseDailyMaximCandidates(content: string): DailyMaximCandidate[] {
  const json = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => ({
        text: typeof item?.text === "string" ? item.text.trim() : "",
        attribution: typeof item?.attribution === "string" ? item.attribution.trim() : "",
        source: typeof item?.source === "string" ? item.source.trim() : "",
      }))
      .filter((item) => {
        const length = [...item.text].length;
        return length >= 6 && length <= 80 && item.attribution.length > 0 && item.source.length > 0;
      })
      .slice(0, 8);
  } catch {
    return [];
  }
}

export function selectFreshVerifiedCandidate(
  candidates: VerifiedDailyMaximCandidate[],
  recentFingerprints: Set<string>,
) {
  return (
    candidates.find((candidate) => !recentFingerprints.has(fingerprintMaxim(candidate.text))) ??
    null
  );
}
