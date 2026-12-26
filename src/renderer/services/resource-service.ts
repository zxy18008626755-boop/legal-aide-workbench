import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ResourceDraft, ResourceRow, ResourceTableName, Tables } from "@/shared/types";
import { requestJson } from "./api-client";

export type { Tables };

export async function listResources<T extends ResourceTableName>(table: T) {
  return requestJson<ResourceRow<T>[]>(`/api/resources/${encodeURIComponent(table)}`, {
    method: "GET",
  });
}

export async function upsertResource<T extends ResourceTableName>(table: T, record: ResourceDraft) {
  return requestJson<string>(`/api/resources/${encodeURIComponent(table)}`, {
    method: "POST",
    body: JSON.stringify(record),
  });
}

export function completeTodoWithWorkLog(task: string | ResourceDraft) {
  return requestJson<string>("/api/todos/complete", {
    method: "POST",
    body: JSON.stringify(typeof task === "string" ? { todoId: task } : { draft: task }),
  });
}

export async function removeResource<T extends ResourceTableName>(table: T, id: string) {
  return requestJson<void>(
    `/api/resources/${encodeURIComponent(table)}/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

export function useList<T extends ResourceTableName>(table: T) {
  return useQuery<ResourceRow<T>[]>({
    queryKey: [table],
    queryFn: () => listResources(table),
  });
}

export type UseUpsertOptions = {
  getSuccessMessage?: (record: ResourceDraft) => string;
  refetchOnError?: boolean;
};

export function useUpsert<T extends ResourceTableName>(table: T, options: UseUpsertOptions = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (record: ResourceDraft) => upsertResource(table, record),
    onSuccess: (_id, record) => {
      queryClient.invalidateQueries({ queryKey: [table] });
      toast.success(options.getSuccessMessage?.(record) ?? "保存成功");
    },
    onError: (error: Error) => {
      if (options.refetchOnError) {
        void queryClient.invalidateQueries({ queryKey: [table] });
      }
      toast.error(error.message || "保存失败");
    },
  });
}

export function useRemove<T extends ResourceTableName>(table: T) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => removeResource(table, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [table] });
      toast.success("已删除");
    },
    onError: (error: Error) => toast.error(error.message || "删除失败"),
  });
}
