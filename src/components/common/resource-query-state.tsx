import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ResourceQueryState({
  variant,
  retrying,
  onRetry,
}: {
  variant: "initial-error" | "stale-error";
  retrying: boolean;
  onRetry: () => void;
}) {
  const initial = variant === "initial-error";

  return (
    <div
      role={initial ? "alert" : "status"}
      data-resource-load-error={initial ? "true" : undefined}
      data-resource-stale-warning={initial ? undefined : "true"}
      className={cn(
        "flex flex-col gap-3 rounded-md border border-amber-300/70 bg-amber-50/70 px-4 py-4 text-amber-950",
        !initial && "sm:flex-row sm:items-center sm:justify-between sm:py-3",
      )}
    >
      <div className="flex min-w-0 gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          {initial && <div className="font-semibold">数据暂时无法加载</div>}
          <div className="text-sm leading-6">
            {initial
              ? "当前记录没有成功读取，请重新加载后再继续操作。"
              : "刷新失败，当前展示上次成功加载的数据。"}
          </div>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        data-resource-retry
        disabled={retrying}
        onClick={onRetry}
        className="min-h-[45px] shrink-0 bg-card"
      >
        <RefreshCw className={cn("h-4 w-4", retrying && "animate-spin")} aria-hidden="true" />
        <span aria-live="polite">{retrying ? "正在加载" : "重新加载"}</span>
      </Button>
    </div>
  );
}
