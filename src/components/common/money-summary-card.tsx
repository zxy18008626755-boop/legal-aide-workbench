import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function MoneySummaryCard({
  label,
  value,
  hint,
  icon,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-md border border-border bg-card p-4 shadow-sm", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs leading-5 text-muted-foreground">{label}</div>
          <div className="mt-1 text-xl font-semibold leading-7 text-foreground">{value}</div>
          {hint && <div className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</div>}
        </div>
        {icon && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted/35 text-primary">
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}
