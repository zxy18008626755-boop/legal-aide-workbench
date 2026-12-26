import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type {
  AttachLegalDocumentInput,
  AttachLegalDocumentResult,
  AdvanceLegalStageInput,
  AdvanceLegalStageResult,
  SetLegalStageInput,
} from "@/shared/types";
import { requestJson } from "./api-client";

const LEGAL_STAGE_QUERY_KEYS = [
  "matters",
  "case_deadline_positions",
  "case_deadline_events",
  "case_deadline_suspensions",
  "case_deadline_extensions",
  "criminal_measure_timeline",
  "documents",
] as const;

export function advanceLegalStage(input: AdvanceLegalStageInput) {
  return requestJson<AdvanceLegalStageResult>("/api/legal-deadlines/advance", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function useAdvanceLegalStage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: advanceLegalStage,
    onSuccess: async (result) => {
      await Promise.all(
        LEGAL_STAGE_QUERY_KEYS.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey: [queryKey] }),
        ),
      );
      toast.success(`已推进至：${result.currentStageName}`);
    },
    onError: (error: Error) => {
      toast.error(error.message || "阶段推进失败，请刷新后重试。");
    },
  });
}

export function setLegalStage(input: SetLegalStageInput) {
  return requestJson<AdvanceLegalStageResult>("/api/legal-deadlines/set-current", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function useSetLegalStage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: setLegalStage,
    onSuccess: async (result) => {
      await Promise.all(
        LEGAL_STAGE_QUERY_KEYS.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey: [queryKey] }),
        ),
      );
      toast.success(`当前阶段已更新：${result.currentStageName}`);
    },
    onError: (error: Error) => {
      toast.error(error.message || "当前阶段保存失败，请刷新后重试。");
    },
  });
}

export function attachLegalDocument(input: AttachLegalDocumentInput) {
  return requestJson<AttachLegalDocumentResult>("/api/legal-deadlines/attach-document", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function useAttachLegalDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: attachLegalDocument,
    onSuccess: async () => {
      await Promise.all(
        LEGAL_STAGE_QUERY_KEYS.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey: [queryKey] }),
        ),
      );
      toast.success("文件已上传并绑定到期限节点");
    },
  });
}
