import { cn } from "@/lib/utils";

type Tone = "default" | "destructive" | "warning" | "info" | "success" | "muted";

const map: Record<Tone, string> = {
  default: "bg-secondary text-secondary-foreground",
  destructive: "bg-destructive/12 text-destructive border border-destructive/30",
  warning: "bg-warning/15 text-warning-foreground border border-warning/40",
  info: "bg-info/15 text-info border border-info/30",
  success: "bg-success/15 text-success border border-success/30",
  muted: "bg-muted text-muted-foreground border border-border",
};

export function StatusPill({ tone = "default", children, className }: {
  tone?: Tone; children: React.ReactNode; className?: string;
}) {
  return (
    <span className={cn(
      "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
      map[tone], className,
    )}>{children}</span>
  );
}
