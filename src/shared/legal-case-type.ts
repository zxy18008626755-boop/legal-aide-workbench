export type CaseTypeCode = "criminal" | "civil" | "bankruptcy" | "other";

const CASE_TYPE_MAP: Record<string, CaseTypeCode> = {
  criminal: "criminal",
  civil: "civil",
  bankruptcy: "bankruptcy",
  刑事: "criminal",
  刑事案件: "criminal",
  民事: "civil",
  民事案件: "civil",
  诉讼: "civil",
  破产: "bankruptcy",
  破产案件: "bankruptcy",
  重整: "bankruptcy",
  清算: "bankruptcy",
};

export function getCaseTypeCode(type: string | null | undefined): CaseTypeCode {
  return type ? (CASE_TYPE_MAP[type.trim()] ?? "other") : "other";
}
