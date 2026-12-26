import { requestJson, requestText } from "./api-client";

export interface DataAuditIssue {
  type: string;
  table: string;
  column: string;
  rowId: string;
  value: string;
  message: string;
}

export interface DataAuditReport {
  dbPath: string;
  dataRoot: string;
  checkedAt: string;
  issueCount: number;
  issues: DataAuditIssue[];
}

export function runDataAudit() {
  return requestJson<DataAuditReport>("/api/diagnostics/data-audit", {
    method: "GET",
  });
}

export function getDataAuditMarkdown() {
  return requestText("/api/diagnostics/data-audit?format=markdown", {
    method: "GET",
    headers: { Accept: "text/markdown" },
  });
}
