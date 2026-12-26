import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { StatusPill } from "@/components/status-pill";
import { cn } from "@/lib/utils";

export function RiskAlert({
  title,
  detail,
  level = "风险",
  actions,
  className,
}: {
  title: ReactNode;
  detail?: ReactNode;
  level?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-md border border-destructive/25 bg-red-50/70 p-3.5 text-red-950",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-destructive/20 bg-white/70 text-destructive">
          <ShieldAlert className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="line-clamp-2 text-sm font-semibold leading-6">{title}</div>
              {detail && <div className="mt-1 text-xs leading-5 text-red-900/70">{detail}</div>}
            </div>
            <div className="flex shrink-0 flex-wrap gap-1 sm:justify-end">
              <StatusPill tone="destructive">{level}</StatusPill>
              {actions}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
