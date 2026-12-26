import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function WorkbenchItem({
  title,
  detail,
  meta,
  actions,
  urgent = false,
  className,
}: {
  title: ReactNode;
  detail?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  urgent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-md border p-3.5",
        urgent ? "border-warning/45 bg-warning/10" : "border-border bg-background/55",
        className,
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="line-clamp-2 text-sm font-medium leading-6 text-foreground">{title}</div>
          {detail && <div className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</div>}
          {meta && <div className="mt-1 text-xs leading-5 text-muted-foreground">{meta}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-1">{actions}</div>}
      </div>
    </div>
  );
}
