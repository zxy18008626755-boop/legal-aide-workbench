import { isValidElement, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Download, Filter, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import {
  ActionToolbar,
  ConfirmDeleteButton,
  EmptyRow,
  Field,
  LoadingRow,
  PageHeader,
} from "@/components/page-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ResourceQueryState } from "@/components/common/resource-query-state";
import { ResourceTableViewToggle } from "@/components/common/resource-table-view-toggle";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { useList, useRemove, useUpsert, type Tables } from "@/lib/db";
import {
  consumeFocusFromCurrentUrl,
  consumeRouteSearchParamFromCurrentUrl,
  readFocusId,
  readRouteSearchFromHref,
} from "@/lib/resource-focus";
import { canConsumeResourceRouteIntent, classifyResourceQuery } from "@/lib/resource-query-state";
import {
  readResourceTableViewMode,
  writeResourceTableViewMode,
  type ResourceTableViewMode,
} from "@/lib/resource-table-view";
import { cn } from "@/lib/utils";
import type { ResourceDraft } from "@/shared/types";

type TableName = keyof Tables;
type ResourceRow<T extends TableName> = Tables[T]["Row"];
type ResourceFormDraft = object & { id?: string };
type DraftSetter<TDraft extends ResourceFormDraft> = (key: string, value: unknown) => void;
type EditableDraft<T extends TableName, TDraft extends ResourceFormDraft> = ResourceRow<T> | TDraft;
const resourceRouteByTable: Partial<Record<TableName, string>> = {
  matters: "/projects",
  agent_fees: "/agent-fees",
  work_logs: "/worklogs",
};

export interface FilterDef<Row> {
  key: string;
  placeholder: string;
  options: string[];
  match: (row: Row, value: string) => boolean;
}

export interface ResourceColumnFocus {
  width: `${number}%`;
  className?: string;
}

export interface ResourcePageColumn<Row> {
  header: string;
  render: (row: Row) => ReactNode;
  className?: string;
  sortValue?: (row: Row) => string | number | null | undefined;
  exportValue?: (row: Row) => ReactNode;
  focus?: ResourceColumnFocus;
}

export interface ResourcePageProps<
  T extends TableName,
  TDraft extends ResourceFormDraft = ResourceRow<T>,
> {
  table: T;
  getSaveSuccessMessage?: (draft: TDraft) => string;
  refetchOnSaveError?: boolean;
  title: string;
  description?: string;
  newLabel?: string;
  searchPlaceholder: string;
  searchKeys: (keyof ResourceRow<T>)[];
  filters?: FilterDef<ResourceRow<T>>[];
  dataFilter?: (row: ResourceRow<T>) => boolean;
  summary?: (rows: ResourceRow<T>[]) => ReactNode;
  viewControls?: ReactNode;
  columns: Array<ResourcePageColumn<ResourceRow<T>>>;
  rowActions?: (row: ResourceRow<T>) => ReactNode;
  renderList?: (context: {
    rows: ResourceRow<T>[];
    isLoading: boolean;
    onEdit: (row: ResourceRow<T>) => void;
    onRemove: (id: string) => void;
  }) => ReactNode;
  emptyDraft: () => TDraft;
  renderForm: (draft: TDraft, set: DraftSetter<TDraft>) => ReactNode;
  validate?: (draft: TDraft) => string | null;
  formTitle?: (isEdit: boolean) => string;
}

export function ResourcePage<
  T extends TableName,
  TDraft extends ResourceFormDraft = ResourceRow<T>,
>(props: ResourcePageProps<T, TDraft>) {
  const { emptyDraft } = props;
  const listQuery = useList(props.table);
  const [manualRetrying, setManualRetrying] = useState(false);
  const manualRetryingRef = useRef(false);
  const data = listQuery.data ?? [];
  const queryPhase = classifyResourceQuery({
    data: listQuery.data,
    isLoading: listQuery.isLoading,
    isFetching: listQuery.isFetching,
    isError: listQuery.isError,
  });
  const canConsumeRouteIntent =
    isCurrentResourceRoute(props.table) && canConsumeResourceRouteIntent(queryPhase);
  const initialLoading = queryPhase === "initial-loading" && !manualRetrying;
  const initialError =
    queryPhase === "initial-error" || (manualRetrying && listQuery.data === undefined);
  const staleError =
    queryPhase === "stale-error" || (manualRetrying && listQuery.data !== undefined);
  const retryList = async () => {
    if (manualRetryingRef.current) return;
    manualRetryingRef.current = true;
    setManualRetrying(true);
    try {
      await listQuery.refetch();
    } finally {
      manualRetryingRef.current = false;
      setManualRetrying(false);
    }
  };
  const upsert = useUpsert(props.table, {
    getSuccessMessage: (record) => props.getSaveSuccessMessage?.(record as TDraft) ?? "保存成功",
    refetchOnError: props.refetchOnSaveError,
  });
  const remove = useRemove(props.table);
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>(() =>
    Object.fromEntries((props.filters ?? []).map((filter) => [filter.key, filter.options[0]])),
  );
  const [editing, setEditing] = useState<EditableDraft<T, TDraft> | null>(null);
  const [autoOpenedNewDraft, setAutoOpenedNewDraft] = useState(false);
  const [focusHandled, setFocusHandled] = useState("");
  const [tableViewModeByTable, setTableViewModeByTable] = useState<
    Partial<Record<TableName, ResourceTableViewMode>>
  >(() => ({ [props.table]: readResourceTableViewMode(props.table) }));
  const tableViewMode = tableViewModeByTable[props.table] ?? readResourceTableViewMode(props.table);
  const routerSearchStr = useRouterState({ select: (state) => state.location.searchStr });
  const searchStr =
    typeof window !== "undefined" && window.location.protocol === "file:"
      ? readRouteSearchFromHref(window.location.href)
      : routerSearchStr;

  useEffect(() => {
    if (
      !canConsumeRouteIntent ||
      editing ||
      autoOpenedNewDraft ||
      consumeRouteSearchParamFromCurrentUrl("new", searchStr, "1") !== "1"
    ) {
      return;
    }
    setEditing(emptyDraft());
    setAutoOpenedNewDraft(true);
  }, [autoOpenedNewDraft, canConsumeRouteIntent, editing, emptyDraft, searchStr]);

  useEffect(() => {
    if (!canConsumeRouteIntent) return;
    const focusId = readFocusId(searchStr);
    if (!focusId || focusHandled === focusId) return;

    const focusedRow = listQuery.data?.find((row) => row.id === focusId);
    setFocusHandled(focusId);
    if (focusedRow) setEditing(focusedRow);
    else toast.error("记录已不存在。");
    consumeFocusFromCurrentUrl(searchStr);
  }, [canConsumeRouteIntent, focusHandled, listQuery.data, searchStr]);

  const focusColumns = useMemo(
    () => props.columns.filter((column) => column.focus),
    [props.columns],
  );
  const effectiveTableViewMode =
    tableViewMode === "focus" && focusColumns.length === 0 ? "full" : tableViewMode;
  const visibleColumns = effectiveTableViewMode === "focus" ? focusColumns : props.columns;

  const changeTableViewMode = (mode: ResourceTableViewMode) => {
    setTableViewModeByTable((current) => ({ ...current, [props.table]: mode }));
    writeResourceTableViewMode(props.table, mode);
  };

  const filtered = useMemo(() => {
    return (listQuery.data ?? []).filter((row) => {
      if (props.dataFilter && !props.dataFilter(row)) {
        return false;
      }

      for (const filter of props.filters ?? []) {
        const value = filterValues[filter.key];
        if (value && value !== filter.options[0] && !filter.match(row, value)) {
          return false;
        }
      }

      if (query) {
        const text = props.searchKeys
          .map((key) => row[key] ?? "")
          .join(" ")
          .toLowerCase();
        if (!text.includes(query.toLowerCase())) return false;
      }

      return true;
    });
  }, [filterValues, listQuery.data, props, query]);

  const exportCsv = () => {
    if (filtered.length === 0) {
      toast.info("当前没有可导出的记录");
      return;
    }

    const rows = filtered.map((row) =>
      props.columns.map((column) =>
        nodeToText(column.exportValue ? column.exportValue(row) : column.render(row)),
      ),
    );
    const csv = toCsv([props.columns.map((column) => column.header), ...rows]);
    downloadCsv(csv, `${props.title}-${todayForFileName()}.csv`);
    toast.success(`已导出 ${filtered.length} 条记录`);
  };

  const focusedTable = effectiveTableViewMode === "focus";

  return (
    <div>
      <PageHeader
        title={props.title}
        description={props.description}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={exportCsv}
              disabled={initialLoading || initialError || filtered.length === 0}
            >
              <Download className="h-4 w-4" />
              导出 CSV
            </Button>
            <Button
              onClick={() => setEditing(props.emptyDraft())}
              disabled={initialLoading || initialError}
            >
              <Plus className="h-4 w-4" />
              {props.newLabel ?? "新增"}
            </Button>
          </div>
        }
      />

      {initialError && (
        <ResourceQueryState
          variant="initial-error"
          retrying={manualRetrying || listQuery.isFetching}
          onRetry={retryList}
        />
      )}
      {!initialError && staleError && (
        <ResourceQueryState
          variant="stale-error"
          retrying={manualRetrying || listQuery.isFetching}
          onRetry={retryList}
        />
      )}
      {!initialError && props.summary?.(data)}

      {!initialError && props.viewControls}

      {!initialError && (
        <ActionToolbar className="lg:items-stretch lg:justify-start lg:flex-col">
          <div className="flex min-w-0 flex-1 flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1 lg:max-w-xl">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={props.searchPlaceholder}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-10 bg-card pl-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <div className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-muted/45 px-3 text-xs font-medium text-muted-foreground">
                <Filter className="h-3.5 w-3.5" />
                筛选
              </div>
              {(props.filters ?? []).map((filter) => (
                <Select
                  key={filter.key}
                  value={filterValues[filter.key]}
                  onValueChange={(value) =>
                    setFilterValues((current) => ({ ...current, [filter.key]: value }))
                  }
                >
                  <SelectTrigger
                    aria-label={filter.placeholder}
                    className="h-10 w-full bg-card sm:w-40"
                  >
                    <SelectValue placeholder={filter.placeholder} />
                  </SelectTrigger>
                  <SelectContent>
                    {filter.options.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ))}
              <div className="inline-flex h-10 items-center rounded-md border border-border bg-muted/40 px-3 text-xs font-medium text-muted-foreground">
                共 {filtered.length} 条
              </div>
              {!props.renderList && (
                <ResourceTableViewToggle
                  mode={effectiveTableViewMode}
                  onModeChange={changeTableViewMode}
                />
              )}
            </div>
          </div>
        </ActionToolbar>
      )}

      {!initialError &&
        (props.renderList ? (
          props.renderList({
            rows: filtered,
            isLoading: initialLoading,
            onEdit: setEditing,
            onRemove: (id) => remove.mutate(id),
          })
        ) : (
          <div className="office-surface overflow-hidden">
            <div
              data-resource-table-scroll
              className={focusedTable ? "overflow-x-auto lg:overflow-x-hidden" : "overflow-x-auto"}
            >
              <table
                data-resource-table-mode={effectiveTableViewMode}
                className={cn(
                  "office-table",
                  focusedTable ? "min-w-[42rem] table-fixed lg:min-w-0 lg:w-full" : "min-w-max",
                )}
              >
                {focusedTable && (
                  <colgroup>
                    {visibleColumns.map((column) => (
                      <col key={column.header} style={{ width: column.focus?.width }} />
                    ))}
                    <col style={{ width: "7.5rem" }} />
                  </colgroup>
                )}
                <thead>
                  <tr>
                    {visibleColumns.map((column) => (
                      <th
                        key={column.header}
                        className={focusedTable ? "whitespace-normal" : "whitespace-nowrap"}
                      >
                        {column.header}
                      </th>
                    ))}
                    <th className="sticky right-0 bg-muted text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {initialLoading ? (
                    <LoadingRow colSpan={visibleColumns.length + 1} />
                  ) : filtered.length === 0 ? (
                    <EmptyRow colSpan={visibleColumns.length + 1} />
                  ) : (
                    filtered.map((row) => (
                      <tr key={row.id} className="align-top transition-colors hover:bg-muted/30">
                        {visibleColumns.map((column) => (
                          <td
                            key={column.header}
                            className={cn(
                              "leading-6",
                              focusedTable ? column.focus?.className : column.className,
                            )}
                          >
                            {column.render(row)}
                          </td>
                        ))}
                        <td className="sticky right-0 bg-card shadow-[-8px_0_12px_-12px_rgba(0,0,0,0.25)]">
                          <div className="flex justify-end gap-1">
                            {props.rowActions?.(row)}
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => setEditing(row)}
                              aria-label="编辑"
                              className="text-muted-foreground"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <ConfirmDeleteButton onConfirm={() => remove.mutate(row.id)} />
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))}

      {editing && (
        <FormSheet
          key={editing.id ?? "new"}
          initial={editing as TDraft}
          title={(props.formTitle ?? ((isEdit) => (isEdit ? "编辑记录" : "新增记录")))(
            !!editing.id,
          )}
          onCancel={() => setEditing(null)}
          saving={upsert.isPending}
          validate={props.validate}
          onSave={(draft) => upsert.mutateAsync(draft as ResourceDraft)}
          renderForm={props.renderForm}
        />
      )}
    </div>
  );
}

function FormSheet<TDraft extends ResourceFormDraft>({
  initial,
  title,
  onCancel,
  saving,
  validate,
  onSave,
  renderForm,
}: {
  initial: TDraft;
  title: string;
  onCancel: () => void;
  saving: boolean;
  validate?: (draft: TDraft) => string | null;
  onSave: (draft: TDraft) => Promise<string>;
  renderForm: (draft: TDraft, set: DraftSetter<TDraft>) => ReactNode;
}) {
  const [draft, setDraft] = useState<TDraft>(initial);
  const [initialSnapshot] = useState(() => JSON.stringify(initial));
  const writing = useRef(false);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const isWriting = () => writing.current || saving;
  const guard = useUnsavedChanges({
    isDirty: JSON.stringify(draft) !== initialSnapshot,
    isPending: isWriting,
    onClose: onCancel,
    focusScopeSelector: "[data-resource-form]",
    getFallbackFocus: () => cancelButton.current,
  });
  const set: DraftSetter<TDraft> = (key, value) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const saveDraft = async () => {
    if (isWriting() || guard.open) return;
    const error = validate?.(draft);
    if (error) {
      toast.error(error);
      return;
    }
    writing.current = true;
    try {
      await onSave(draft);
      onCancel();
    } catch {
      // useUpsert shows the error while the draft stays open for correction.
    } finally {
      writing.current = false;
    }
  };

  return (
    <Sheet open onOpenChange={(open) => !open && guard.requestClose()}>
      <SheetContent
        data-resource-form
        aria-busy={saving}
        closeDisabled={saving}
        className="w-full overflow-y-auto p-0 sm:max-w-3xl"
        onEscapeKeyDown={(event) => {
          if (isWriting()) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (isWriting()) event.preventDefault();
        }}
      >
        <SheetHeader className="border-b border-border px-6 py-5 text-left">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>填写结构化台账信息，保存后会写入本地 SQLite。</SheetDescription>
        </SheetHeader>
        <fieldset
          disabled={saving}
          className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-5 px-6 py-5 sm:grid-cols-2"
        >
          {renderForm(draft, set)}
        </fieldset>
        <SheetFooter className="sticky bottom-0 border-t border-border bg-background px-6 py-4">
          <Button
            ref={cancelButton}
            data-resource-form-cancel
            type="button"
            variant="outline"
            disabled={saving}
            onClick={guard.requestClose}
          >
            取消
          </Button>
          <Button
            data-resource-form-save
            type="button"
            disabled={saving}
            onClick={() => void saveDraft()}
          >
            {saving ? "正在保存…" : "保存"}
          </Button>
        </SheetFooter>
        <UnsavedChangesDialog guard={guard} scope="resource-form" />
      </SheetContent>
    </Sheet>
  );
}

export function MatterSelect({
  value,
  onChange,
  matters,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  matters: { id: string; name: string }[];
}) {
  return (
    <Select
      value={value ?? "none"}
      onValueChange={(nextValue) => onChange(nextValue === "none" ? null : nextValue)}
    >
      <SelectTrigger className="h-10">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">不关联</SelectItem>
        {matters.map((matter) => (
          <SelectItem key={matter.id} value={matter.id}>
            {matter.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export { Field };
function nodeToText(value: ReactNode): string {
  if (value === null || value === undefined || typeof value === "boolean") return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(nodeToText).filter(Boolean).join(" ");
  if (isValidElement<{ children?: ReactNode }>(value)) {
    return nodeToText(value.props.children);
  }
  return "";
}

function toCsv(rows: string[][]) {
  return `\ufeff${rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n")}`;
}

function escapeCsvCell(value: string) {
  const normalized = value.replace(/\r?\n/g, " ").trim();
  if (/[",\r\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function downloadCsv(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = sanitizeFileName(filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function sanitizeFileName(filename: string) {
  return filename.replace(/[\\/:*?"<>|]+/g, "-");
}

function todayForFileName() {
  return new Date().toISOString().slice(0, 10);
}

function isCurrentResourceRoute(table: TableName) {
  if (typeof window === "undefined") return false;
  const currentPath =
    window.location.protocol === "file:"
      ? new URL(window.location.hash.slice(1) || "/", "http://route.local").pathname
      : window.location.pathname;
  return currentPath === (resourceRouteByTable[table] ?? `/${table}`);
}
