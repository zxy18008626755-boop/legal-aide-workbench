import { FALLBACK_DAILY_MAXIM, type DailyMaximViewModel } from "@/components/daily-maxim-content";
import { getDailyMaxim } from "@/renderer/services/daily-maxim-service";
import { useQuery } from "@tanstack/react-query";

export function DailyMaximSlip({
  maxim: provided,
  variant = "strip",
}: {
  maxim?: DailyMaximViewModel;
  variant?: "strip" | "calendar";
}) {
  const query = useQuery({
    queryKey: ["daily-maxim"],
    queryFn: ({ signal }) => getDailyMaxim(signal),
    enabled: !provided,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  const remote: DailyMaximViewModel | null = query.data
    ? {
        text: query.data.text,
        attribution: query.data.attribution,
        sourceUrl: query.data.sourceUrl,
        statusLabel:
          query.data.deliveryMode === "network"
            ? "已联网核验"
            : query.data.deliveryMode === "cache"
              ? "今日缓存"
              : "离线法谚",
      }
    : null;
  const maxim = provided ??
    remote ?? {
      ...FALLBACK_DAILY_MAXIM,
      statusLabel: query.isError ? "离线法谚" : "正在更新每日法谚",
    };
  const content =
    variant === "calendar" ? (
      <>
        <span className="mb-2 flex items-center gap-2 text-[10px] tracking-[0.2em] text-primary/75">
          <span className="h-px w-4 bg-primary/40" aria-hidden="true" />
          每日法谚
        </span>
        <span className="block break-words font-serif text-sm font-medium leading-7 tracking-wide text-foreground/85">
          {maxim.text}
        </span>
        <span className="mt-2 block break-words text-[10px] leading-5 text-muted-foreground">
          {maxim.attribution}
          {maxim.sourceUrl && (
            <span className="ml-1 text-primary/65" aria-hidden="true">
              ↗
            </span>
          )}
        </span>
        {maxim.statusLabel && <span className="sr-only">{maxim.statusLabel}</span>}
      </>
    ) : (
      <>
        <span
          aria-hidden="true"
          className="grid h-7 w-7 shrink-0 place-items-center border border-primary/60 font-serif text-xs font-semibold text-primary"
        >
          法
        </span>
        <span
          title={maxim.text}
          className="min-w-0 flex-1 truncate font-serif text-sm font-semibold text-foreground"
        >
          “{maxim.text}”
        </span>
        <span className="max-w-[44%] shrink-0 truncate text-right text-xs text-muted-foreground">
          {maxim.attribution}
          {maxim.statusLabel && (
            <span className="ml-2 hidden lg:inline">· {maxim.statusLabel}</span>
          )}
        </span>
        {maxim.statusLabel && <span className="sr-only">{maxim.statusLabel}</span>}
      </>
    );
  const className =
    variant === "calendar"
      ? "block min-w-0 rounded-sm transition-colors hover:text-primary"
      : "flex min-h-11 items-center gap-3 border-l-2 border-primary bg-secondary/55 px-3 py-2";

  return maxim.sourceUrl ? (
    <a
      data-daily-maxim-slip
      data-maxim-layout={variant}
      data-maxim-mode={query.data?.deliveryMode ?? "provided"}
      href={maxim.sourceUrl}
      target="_blank"
      rel="noreferrer"
      className={`${className} outline-none focus-visible:ring-2 focus-visible:ring-ring`}
    >
      {content}
    </a>
  ) : (
    <div
      data-daily-maxim-slip
      data-maxim-layout={variant}
      data-maxim-mode={query.data?.deliveryMode ?? "fallback"}
      className={className}
    >
      {content}
    </div>
  );
}
