import { Link } from "@tanstack/react-router";
import { ArrowRight, Clock3, FolderOpen, RefreshCw, Star } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { HomeActionDeskModel, HomeActionItem, HomeActionTone } from "@/lib/home-action-desk";
import type { selectRecentMatterItems } from "@/lib/recent-matters";
import { cn } from "@/lib/utils";

type ErrorKind = "matters" | "todos" | "deadlines" | "risks";
type ActionSectionKind = Exclude<ErrorKind, "matters">;

export interface HomeActionDeskProps {
  model: HomeActionDeskModel;
  recentMatters: ReturnType<typeof selectRecentMatterItems>;
  loading: boolean;
  errors: Record<ErrorKind, boolean>;
  onRetry: (kind: ErrorKind) => void;
}

const actionStyles: Record<HomeActionTone, string> = {
  destructive: "border-l-destructive bg-destructive/[0.035] hover:bg-destructive/[0.07]",
  warning: "border-l-amber-500 bg-amber-500/[0.035] hover:bg-amber-500/[0.07]",
  info: "border-l-sky-500 bg-sky-500/[0.035] hover:bg-sky-500/[0.07]",
};

const reasonStyles: Record<HomeActionTone, string> = {
  destructive: "bg-destructive/10 text-destructive",
  warning: "bg-amber-500/10 text-amber-800 dark:text-amber-300",
  info: "bg-sky-500/10 text-sky-800 dark:text-sky-300",
};

export function HomeActionDesk({
  model,
  recentMatters,
  loading,
  errors,
  onRetry,
}: HomeActionDeskProps): ReactNode {
  const hasError = errors.matters || errors.todos || errors.deadlines || errors.risks;

  return (
    <div className="mt-4 space-y-4">
      <nav
        data-home-summary
        aria-label="今日状态摘要"
        className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md border border-border/80 bg-card px-4 py-3 text-sm text-muted-foreground shadow-sm"
      >
        <SummaryLink
          href="/todos?view=overdue"
          label="逾期待办"
          value={loading || errors.todos ? null : model.summary.overdueTodos}
        />
        <SummaryLink
          href="/schedule?kind=deadline&view=attention"
          label="期限关注"
          value={loading || errors.deadlines ? null : model.summary.deadlineAttention}
        />
        <SummaryLink
          href="/risks?scope=unresolved-high"
          label="未化解高风险"
          value={loading || errors.risks ? null : model.summary.unresolvedHighRisks}
        />
      </nav>

      {loading ? (
        <div data-home-action-loading aria-busy="true" aria-label="正在加载今日行动">
          <HomeActionSkeleton />
        </div>
      ) : model.hasActions || hasError ? (
        <div
          data-home-action-grid
          className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.38fr)_minmax(320px,1fr)]"
        >
          {errors.matters ? (
            <div className="lg:col-span-2">
              <ErrorRow
                kind="matters"
                message="案件信息暂时无法加载，行动项中的案件名称可能不完整。"
                onRetry={onRetry}
              />
            </div>
          ) : null}

          <ActionSection
            data-home-action-section="todos"
            kind="todos"
            title="待办与跟进"
            items={model.todos}
            error={errors.todos}
            onRetry={onRetry}
          />

          <div className="space-y-4">
            <ActionSection
              data-home-action-section="deadlines"
              kind="deadlines"
              title="期限关注"
              items={model.deadlines}
              error={errors.deadlines}
              onRetry={onRetry}
            />
            <ActionSection
              data-home-action-section="risks"
              kind="risks"
              title="风险"
              items={model.risks}
              error={errors.risks}
              onRetry={onRetry}
            />
          </div>
        </div>
      ) : (
        <RecentMatterContinuation recentMatters={recentMatters} />
      )}
    </div>
  );
}

function SummaryLink({
  href,
  label,
  value,
}: {
  href: string;
  label: string;
  value: number | null;
}) {
  const destination = parseInternalDestination(href);

  return (
    <Link
      to={destination.to}
      search={destination.search}
      className="inline-flex min-h-11 items-center gap-2 rounded-sm px-1 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
    >
      <strong className="text-base font-semibold tabular-nums text-foreground">
        {value ?? "—"}
      </strong>
      <span>{label}</span>
    </Link>
  );
}

function ActionSection({
  "data-home-action-section": sectionKind,
  kind,
  title,
  items,
  error,
  onRetry,
}: {
  "data-home-action-section": ActionSectionKind;
  kind: ActionSectionKind;
  title: string;
  items: HomeActionItem[];
  error: boolean;
  onRetry: HomeActionDeskProps["onRetry"];
}) {
  const headingId = `home-action-${kind}-title`;
  const allDestination = parseInternalDestination(
    kind === "todos"
      ? "/todos?view=all"
      : kind === "deadlines"
        ? "/schedule?kind=deadline&view=attention"
        : `/${kind}`,
  );

  return (
    <section
      data-home-action-section={sectionKind}
      aria-labelledby={headingId}
      className="overflow-hidden rounded-md border border-border bg-card shadow-sm"
    >
      <div className="flex min-h-11 items-center justify-between border-b border-border/80 px-4 py-2.5">
        <h2 id={headingId} className="font-semibold text-foreground">
          {title}
        </h2>
        <Link
          to={allDestination.to}
          search={allDestination.search}
          className="inline-flex min-h-11 items-center gap-1 rounded-sm px-1 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
        >
          查看全部
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {error ? (
        <ErrorRow
          kind={kind}
          message={
            kind === "todos"
              ? "待办与跟进暂时无法加载。"
              : kind === "deadlines"
                ? "期限信息暂时无法加载。"
                : "风险信息暂时无法加载。"
          }
          onRetry={onRetry}
        />
      ) : items.length > 0 ? (
        <div className="divide-y divide-border/70">
          {items.map((item) => (
            <ActionRow key={`${item.kind}-${item.id}`} item={item} />
          ))}
        </div>
      ) : (
        <p className="px-4 py-6 text-sm text-muted-foreground">当前没有需要优先处理的{title}。</p>
      )}
    </section>
  );
}

function ActionRow({ item }: { item: HomeActionItem }) {
  const destination = parseInternalDestination(item.href);

  return (
    <Link
      data-home-action-kind={item.kind}
      data-home-action-id={item.id}
      data-home-action-pinned={item.pinned ? "true" : undefined}
      to={destination.to}
      search={destination.search}
      className={cn(
        "group block min-h-11 border-l-[3px] px-4 py-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40",
        actionStyles[item.tone],
      )}
    >
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div
            data-home-action-title
            className="flex min-w-0 items-start gap-1.5 break-words text-sm font-medium leading-6 text-foreground"
          >
            {item.pinned ? (
              <Star
                aria-label="首页置顶"
                className="mt-1 h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500"
              />
            ) : null}
            <span>{item.title}</span>
          </div>
          {item.sourceLabel ? (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-muted-foreground">
              <span data-home-action-source>{item.sourceLabel}</span>
              {item.dateOriginLabel ? (
                <span data-home-action-origin className="text-primary/80">
                  {item.dateOriginLabel}
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span data-home-action-matter className="min-w-0 break-words">
              {item.matterName}
            </span>
            <span data-home-action-date className="inline-flex items-center gap-1 tabular-nums">
              <Clock3 className="h-3.5 w-3.5" />
              {item.reasonCode === "deadline_reminder" ? "截止 " : ""}
              {formatActionDate(item.date)}
            </span>
          </div>
        </div>
        <span
          data-home-action-reason
          className={cn(
            "max-w-full shrink-0 whitespace-normal rounded-sm px-2 py-1 text-left text-xs font-medium leading-5",
            reasonStyles[item.tone],
          )}
        >
          {item.reason}
        </span>
      </div>
    </Link>
  );
}

function ErrorRow({
  kind,
  message,
  onRetry,
}: {
  kind: ErrorKind;
  message: string;
  onRetry: HomeActionDeskProps["onRetry"];
}) {
  return (
    <div
      role="alert"
      data-home-action-error={kind}
      className="flex min-h-11 flex-col gap-3 rounded-md border border-destructive/20 bg-destructive/[0.035] px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="leading-6 text-foreground">{message}</span>
      <Button type="button" variant="outline" size="sm" onClick={() => onRetry(kind)}>
        <RefreshCw className="h-4 w-4" />
        重试
      </Button>
    </div>
  );
}

function RecentMatterContinuation({ recentMatters }: Pick<HomeActionDeskProps, "recentMatters">) {
  return (
    <section
      data-home-empty
      aria-labelledby="home-recent-matters-title"
      className="rounded-md border border-border bg-card p-5 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-md bg-primary/8 p-2 text-primary">
          <FolderOpen className="h-5 w-5" />
        </div>
        <div>
          <h2 id="home-recent-matters-title" className="font-semibold text-foreground">
            今日暂无紧急行动
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">可继续处理最近查看的案件。</p>
        </div>
      </div>

      {recentMatters.length > 0 ? (
        <div data-home-recent-matters className="mt-4 grid gap-2 md:grid-cols-3">
          {recentMatters.map((matter) => {
            const destination = parseInternalDestination(matter.href);
            return (
              <Link
                key={matter.id}
                data-home-recent-matter-id={matter.id}
                to={destination.to}
                search={destination.search}
                className="group min-h-11 rounded-md border border-border/80 px-3 py-3 outline-none transition-colors hover:border-primary/30 hover:bg-accent/45 focus-visible:ring-2 focus-visible:ring-ring/35"
              >
                <div className="break-words text-sm font-medium text-foreground">{matter.name}</div>
                <div className="mt-1 text-xs leading-5 text-muted-foreground">
                  {matter.type} · {matter.stage || "阶段待维护"}
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  最近查看：{formatRecentVisit(matter.lastVisitedAt)}
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div data-home-recent-matters className="mt-4">
          <Link
            to="/projects"
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-input bg-card px-4 py-2 text-sm font-medium shadow-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/35"
          >
            查看全部案件
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </section>
  );
}

function HomeActionSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.38fr)_minmax(320px,1fr)]">
      <Skeleton className="h-72 rounded-md" />
      <div className="space-y-4">
        <Skeleton className="h-32 rounded-md" />
        <Skeleton className="h-32 rounded-md" />
      </div>
    </div>
  );
}

function formatActionDate(value: string | null) {
  if (!value) return "日期待定";
  return value.slice(0, 10);
}

function formatRecentVisit(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "时间未知";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function parseInternalDestination(href: string) {
  const url = new URL(href, "http://local.invalid");
  return {
    to: url.pathname,
    search: Object.fromEntries(url.searchParams.entries()),
  };
}
