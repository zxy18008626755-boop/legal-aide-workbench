import type { GlobalSearchResponse } from "@/shared/types";
import { requestJson } from "./api-client";

export function searchGlobalRecordsRequest(
  query: string,
  options: { limit?: number; signal?: AbortSignal } = {},
) {
  const params = new URLSearchParams({
    q: query,
    limit: String(options.limit ?? 40),
  });
  return requestJson<GlobalSearchResponse>(`/api/search?${params.toString()}`, {
    method: "GET",
    signal: options.signal,
  });
}
