import { requestJson } from "@/renderer/services/api-client";
import type { DailyMaximResponse } from "@/shared/types";

export function getDailyMaxim(signal?: AbortSignal) {
  return requestJson<DailyMaximResponse>("/api/daily-maxim", { method: "GET", signal });
}
