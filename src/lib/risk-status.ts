import type { Risk } from "@/shared/types";

export function isRiskResolved(status: string) {
  return status === "已缓解" || status === "已化解";
}

export function isUnresolvedHighRisk(risk: Pick<Risk, "level" | "status">) {
  return risk.level === "高" && !isRiskResolved(risk.status);
}
