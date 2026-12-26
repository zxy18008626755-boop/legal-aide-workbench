import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  AlarmClock,
  Archive,
  BadgeDollarSign,
  BriefcaseBusiness,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  FileText,
  HandCoins,
  LoaderCircle,
  Megaphone,
  MessageSquareText,
  RotateCw,
  Search,
  ShieldAlert,
  Star,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { searchGlobalRecordsRequest } from "@/renderer/services/global-search-service";
import type { GlobalSearchKind, GlobalSearchResponse, GlobalSearchResult } from "@/shared/types";

const KIND_ICONS: Record<GlobalSearchKind, LucideIcon> = {
  matter: BriefcaseBusiness,
  todo: CheckSquare,
  deadline: AlarmClock,
  document: FileText,
  claim: ClipboardList,
  asset: Archive,
  notice: Megaphone,
  risk: ShieldAlert,
  communication: MessageSquareText,
  agent_fee: HandCoins,
  expense: BadgeDollarSign,
  work_log: ClipboardList,
  major_event: Star,
  calendar_event: CalendarDays,
};

export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState<GlobalSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryNonce, setRetryNonce] = useState(0);
  const normalizedQuery = query.trim().replace(/\s+/g, " ");

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    if (!open || normalizedQuery.length < 2) {
      setLoading(false);
      setError("");
      setResponse(null);
      return;
    }

    const controller = new AbortController();
    setLoading(false);
    setError("");
    setResponse(null);
    const timer = window.setTimeout(() => {
      setLoading(true);
      void searchGlobalRecordsRequest(normalizedQuery, { signal: controller.signal })
        .then((nextResponse) => {
          if (!controller.signal.aborted) setResponse(nextResponse);
        })
        .catch((requestError: unknown) => {
          if (controller.signal.aborted) return;
          setError(requestError instanceof Error ? requestError.message : "搜索失败，请重试。");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [normalizedQuery, open, retryNonce]);

  const groups = useMemo(() => {
    const grouped = new Map<string, GlobalSearchResult[]>();
    for (const result of response?.results ?? []) {
      const group = grouped.get(result.kindLabel) ?? [];
      group.push(result);
      grouped.set(result.kindLabel, group);
    }
    return [...grouped.entries()];
  }, [response]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) return;
    setQuery("");
    setResponse(null);
    setError("");
    setLoading(false);
  };

  const openResult = (result: GlobalSearchResult) => {
    handleOpenChange(false);
    void router.navigate({ href: result.href });
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        data-global-search-trigger
        onClick={() => setOpen(true)}
        className="h-9 w-9 shrink-0 justify-center px-0 lg:w-60 lg:justify-start lg:px-3"
        aria-label="全局搜索"
        title="全局搜索"
      >
        <Search className="h-4 w-4 shrink-0" />
        <span
          data-global-search-label
          className="hidden min-w-0 flex-1 truncate text-left text-sm text-muted-foreground lg:inline"
        >
          搜索案件、日程、待办、文书……
        </span>
        <kbd
          data-global-search-shortcut
          className="hidden shrink-0 items-center rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium leading-4 text-muted-foreground lg:inline-flex"
        >
          Ctrl K
        </kbd>
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          data-global-search-dialog
          className="w-[calc(100%-2rem)] gap-0 overflow-hidden p-0 sm:max-w-2xl [&>button]:right-3 [&>button]:top-3"
        >
          <DialogTitle className="sr-only">全局搜索</DialogTitle>
          <DialogDescription className="sr-only">
            搜索本地案件、日程、待办、期限、文书和其他业务记录，支持查找已完成日程。
          </DialogDescription>
          <Command shouldFilter={false}>
            <CommandInput
              data-global-search-input
              value={query}
              onValueChange={setQuery}
              maxLength={100}
              placeholder="搜索案件、案号、人员、日程、待办或文书"
              className="pr-10"
            />
            <CommandList className="max-h-[min(65vh,560px)]">
              {normalizedQuery.length < 2 && <SearchState>再输入一些内容开始搜索</SearchState>}
              {normalizedQuery.length >= 2 && loading && (
                <SearchState>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  正在搜索本地资料
                </SearchState>
              )}
              {normalizedQuery.length >= 2 && !loading && error && (
                <div className="flex flex-col items-center gap-3 px-5 py-8 text-center">
                  <div className="text-sm font-medium text-foreground">搜索暂时失败</div>
                  <div className="max-w-md text-xs leading-5 text-muted-foreground">{error}</div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setRetryNonce((current) => current + 1)}
                  >
                    <RotateCw className="h-4 w-4" />
                    重新搜索
                  </Button>
                </div>
              )}
              {normalizedQuery.length >= 2 &&
                !loading &&
                !error &&
                response?.results.length === 0 && (
                  <SearchState data-global-search-empty>未找到相关记录</SearchState>
                )}
              {!loading &&
                !error &&
                groups.map(([label, results]) => (
                  <CommandGroup key={label} heading={label}>
                    {results.map((result) => {
                      const Icon = KIND_ICONS[result.kind];
                      return (
                        <CommandItem
                          key={`${result.kind}:${result.id}`}
                          value={`${result.kind}:${result.id}`}
                          data-global-search-result
                          data-global-search-kind={result.kind}
                          data-global-search-id={result.id}
                          onSelect={() => openResult(result)}
                          className="min-h-16 items-start gap-3 rounded-md px-3 py-2.5"
                        >
                          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-foreground">
                              {result.title}
                            </div>
                            {result.subtitle && (
                              <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                {result.subtitle}
                              </div>
                            )}
                            {result.snippet && result.snippet !== result.title && (
                              <div className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                                {result.snippet}
                              </div>
                            )}
                          </div>
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>
                ))}
              {!loading && !error && response?.truncated && (
                <div className="border-t border-border px-4 py-2 text-center text-xs text-muted-foreground">
                  结果较多，请增加关键词缩小范围
                </div>
              )}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SearchState({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className="flex min-h-28 items-center justify-center gap-2 px-5 py-8 text-center text-sm text-muted-foreground"
      {...props}
    >
      {children}
    </div>
  );
}
