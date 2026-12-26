import { cn } from "@/lib/utils";

type Tone = "default" | "destructive" | "warning" | "info" | "success" | "muted" | "ai";

const map: Record<Tone, string> = {
  default: "border border-slate-200 bg-slate-50 text-slate-700",
  destructive:
    "border border-red-200 bg-red-50 text-red-700 shadow-[inset_3px_0_0_rgb(220_38_38_/_0.55)]",
  warning: "border border-amber-200 bg-amber-50 text-amber-800",
  info: "border border-sky-200 bg-sky-50 text-sky-700",
  success: "border border-emerald-200 bg-emerald-50 text-emerald-700",
  muted: "border border-slate-200 bg-slate-100/70 text-slate-600",
  ai: "border border-indigo-200 bg-indigo-50 text-indigo-700",
};

export function StatusPill({
  tone = "default",
  children,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold leading-5 whitespace-nowrap",
        map[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
