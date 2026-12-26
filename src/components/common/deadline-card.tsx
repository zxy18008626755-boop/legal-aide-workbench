import { CalendarClock } from "lucide-react";
import type { ReactNode } from "react";
import { StatusPill } from "@/components/status-pill";
import { cn } from "@/lib/utils";

export function DeadlineCard({
  title,
  dueDate,
  detail,
  status,
  urgent = false,
  actions,
  className,
}: {
  title: ReactNode;
  dueDate?: ReactNode;
  detail?: ReactNode;
  status?: ReactNode;
  urgent?: boolean;
  actions?: ReactNode;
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
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-primary">
          <CalendarClock className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="line-clamp-2 text-sm font-medium leading-6 text-foreground">
                {title}
              </div>
              {dueDate && (
                <div className="mt-1 text-xs leading-5 text-muted-foreground">{dueDate}</div>
              )}
              {detail && (
                <div className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</div>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap gap-1 sm:justify-end">
              {status && <StatusPill tone={urgent ? "warning" : "info"}>{status}</StatusPill>}
              {actions}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
