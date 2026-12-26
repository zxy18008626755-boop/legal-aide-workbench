import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ResourceCard({
  title,
  eyebrow,
  meta,
  detail,
  tags,
  actions,
  accent = false,
  className,
}: {
  title: ReactNode;
  eyebrow?: ReactNode;
  meta?: ReactNode;
  detail?: ReactNode;
  tags?: ReactNode;
  actions?: ReactNode;
  accent?: boolean;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "min-w-0 rounded-md border bg-card p-4 shadow-sm transition-colors",
        accent ? "border-warning/45 bg-warning/10" : "border-border hover:border-primary/25",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          {eyebrow && <div className="mb-2 flex flex-wrap items-center gap-2">{eyebrow}</div>}
          <div className="break-words text-base font-semibold leading-7 text-foreground">
            {title}
          </div>
          {meta && <div className="mt-3 grid min-w-0 gap-2 text-sm sm:grid-cols-2">{meta}</div>}
          {detail && (
            <div className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
              {detail}
            </div>
          )}
          {tags && <div className="mt-3 flex flex-wrap gap-1.5">{tags}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </article>
  );
}

export function ResourceMeta({
  label,
  value,
  icon,
}: {
  label: string;
  value?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md border border-border/70 bg-muted/25 px-3 py-2">
      {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-sm text-foreground">{value || "-"}</span>
    </div>
  );
}
