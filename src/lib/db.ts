// Typed entity definitions + generic CRUD hooks built on Supabase + TanStack Query.
// All tables follow the same shape: owner_id (auto-set on insert), created_at, updated_at.
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export type Tables = Database["public"]["Tables"];
export type Matter = Tables["matters"]["Row"];
export type WorkLog = Tables["work_logs"]["Row"];
export type Deadline = Tables["deadlines"]["Row"];
export type Todo = Tables["todos"]["Row"];
export type DocOutput = Tables["documents"]["Row"];
export type Risk = Tables["risks"]["Row"];
export type Communication = Tables["communications"]["Row"];
export type Expense = Tables["expenses"]["Row"];

export const MATTER_TYPES = ["破产","清算","重整","诉讼","仲裁","执行","合同审查","法律顾问","专项服务","其他"] as const;
export const MATTER_STATUSES = ["进行中","暂停","已结案","归档"] as const;
export const PRIORITIES = ["高","中","低"] as const;
export const RISK_LEVELS = ["高","中","低"] as const;
export const TASK_STATUSES = ["待处理","进行中","已完成","已搁置"] as const;
export const DEADLINE_STATUSES = ["待处理","进行中","已完成","已延期"] as const;
export const RISK_STATUSES = ["待评估","跟踪中","已缓解","已化解","已发生"] as const;
export const EXPENSE_STATUSES = ["待提交","已提交","已审批","已报销","已驳回"] as const;

type TableName = keyof Tables;

// Default order column per table
const ORDER_BY: Partial<Record<TableName, { column: string; ascending: boolean }>> = {
  matters: { column: "created_at", ascending: false },
  work_logs: { column: "log_date", ascending: false },
  deadlines: { column: "due_date", ascending: true },
  todos: { column: "due_date", ascending: true },
  documents: { column: "doc_date", ascending: false },
  risks: { column: "identified_date", ascending: false },
  communications: { column: "comm_date", ascending: false },
  expenses: { column: "expense_date", ascending: false },
};

export function useList<T extends TableName>(table: T) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [table, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const order = ORDER_BY[table]!;
      const { data, error } = await (supabase.from(table) as any)
        .select("*")
        .order(order.column, { ascending: order.ascending });
      if (error) throw error;
      return (data ?? []) as Tables[T]["Row"][];
    },
  });
}

export function useUpsert<T extends TableName>(table: T) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (record: Record<string, any> & { id?: string }) => {
      if (!user) throw new Error("未登录");
      const payload: Record<string, any> = { ...record, owner_id: user.id };
      Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);
      if (record.id) {
        const id = record.id;
        delete payload.id;
        const { error } = await (supabase.from(table) as any).update(payload).eq("id", id);
        if (error) throw error;
      } else {
        delete payload.id;
        const { error } = await (supabase.from(table) as any).insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [table] });
      toast.success("保存成功");
    },
    onError: (e: any) => toast.error(e.message ?? "保存失败"),
  });
}

export function useRemove<T extends TableName>(table: T) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from(table) as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [table] });
      toast.success("已删除");
    },
    onError: (e: any) => toast.error(e.message ?? "删除失败"),
  });
}


// ============ Utilities ============
export const todayStr = () => new Date().toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => {
  const x = new Date(d); x.setDate(x.getDate() + n);
  return x.toISOString().slice(0, 10);
};
export function daysUntil(date: string | null | undefined): number {
  if (!date) return Infinity;
  const a = new Date(date.slice(0, 10) + "T00:00:00").getTime();
  const b = new Date(todayStr() + "T00:00:00").getTime();
  return Math.round((a - b) / (1000 * 60 * 60 * 24));
}
export function deadlineBucket(d: Pick<Deadline, "due_date" | "status">) {
  if (d.status === "已完成") return { label: "已完成", tone: "success" as const };
  const n = daysUntil(d.due_date);
  if (n < 0) return { label: `逾期 ${Math.abs(n)} 天`, tone: "destructive" as const };
  if (n <= 3) return { label: `${n === 0 ? "今日" : n + " 天"}到期`, tone: "destructive" as const };
  if (n <= 7) return { label: `${n} 天后到期`, tone: "warning" as const };
  if (n <= 15) return { label: `${n} 天后到期`, tone: "info" as const };
  return { label: `${n} 天后`, tone: "muted" as const };
}
