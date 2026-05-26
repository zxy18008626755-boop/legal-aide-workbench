// Generic resource page used by all entity routes. Renders a filterable table
// + a side sheet form. The caller supplies columns, form fields, and filters.
import { useMemo, useState, ReactNode } from "react";
import { useList, useUpsert, useRemove, type Tables } from "@/lib/db";
import { PageHeader, Field, EmptyRow, LoadingRow, ConfirmDeleteButton } from "@/components/page-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil } from "lucide-react";
import { toast } from "sonner";

type TableName = keyof Tables;

export interface FilterDef {
  key: string;
  placeholder: string;
  options: string[]; // first option treated as "全部"
  match: (row: any, value: string) => boolean;
}

export interface ResourcePageProps<T extends TableName> {
  table: T;
  title: string;
  description?: string;
  newLabel?: string;
  searchPlaceholder: string;
  searchKeys: (keyof Tables[T]["Row"])[];
  filters?: FilterDef[];
  columns: Array<{ header: string; render: (row: Tables[T]["Row"]) => ReactNode; className?: string }>;
  emptyDraft: () => Record<string, any>;
  renderForm: (draft: any, set: (k: string, v: any) => void) => ReactNode;
  validate?: (draft: any) => string | null;
  formTitle?: (isEdit: boolean) => string;
}

export function ResourcePage<T extends TableName>(p: ResourcePageProps<T>) {
  const { data = [], isLoading } = useList(p.table);
  const upsert = useUpsert(p.table);
  const remove = useRemove(p.table);
  const [q, setQ] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>(
    () => Object.fromEntries((p.filters ?? []).map((f) => [f.key, f.options[0]])),
  );
  const [editing, setEditing] = useState<any | null>(null);

  const filtered = useMemo(() => {
    return data.filter((row: any) => {
      for (const f of p.filters ?? []) {
        const v = filterValues[f.key];
        if (v && v !== f.options[0] && !f.match(row, v)) return false;
      }
      if (q) {
        const text = p.searchKeys.map((k) => row[k] ?? "").join(" ").toLowerCase();
        if (!text.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [data, q, filterValues, p]);

  return (
    <div>
      <PageHeader title={p.title} description={p.description}
        actions={<Button onClick={() => setEditing(p.emptyDraft())}><Plus className="h-4 w-4" />{p.newLabel ?? "新增"}</Button>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder={p.searchPlaceholder} value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        {(p.filters ?? []).map((f) => (
          <Select key={f.key} value={filterValues[f.key]} onValueChange={(v) => setFilterValues((s) => ({ ...s, [f.key]: v }))}>
            <SelectTrigger className="w-36"><SelectValue placeholder={f.placeholder} /></SelectTrigger>
            <SelectContent>{f.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
          </Select>
        ))}
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {p.columns.map((c) => <th key={c.header} className="px-3 py-2 text-left font-medium whitespace-nowrap">{c.header}</th>)}
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? <LoadingRow colSpan={p.columns.length + 1} />
              : filtered.length === 0 ? <EmptyRow colSpan={p.columns.length + 1} />
              : filtered.map((row: any) => (
                <tr key={row.id} className="border-t border-border hover:bg-muted/30 align-top">
                  {p.columns.map((c) => <td key={c.header} className={`px-3 py-2 ${c.className ?? ""}`}>{c.render(row)}</td>)}
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => setEditing(row)}><Pencil className="h-4 w-4" /></Button>
                      <ConfirmDeleteButton onConfirm={() => remove.mutate(row.id)} />
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <FormSheet
          key={editing.id ?? "new"}
          initial={editing}
          isEdit={!!editing.id}
          title={(p.formTitle ?? ((isEdit) => isEdit ? "编辑记录" : "新增记录"))(!!editing.id)}
          onCancel={() => setEditing(null)}
          onSave={(d) => {
            const err = p.validate?.(d);
            if (err) return toast.error(err);
            upsert.mutate(d, { onSuccess: () => setEditing(null) });
          }}
          renderForm={p.renderForm}
        />
      )}
    </div>
  );
}

function FormSheet({ initial, isEdit, title, onCancel, onSave, renderForm }: {
  initial: any; isEdit: boolean; title: string;
  onCancel: () => void; onSave: (d: any) => void;
  renderForm: (draft: any, set: (k: string, v: any) => void) => ReactNode;
}) {
  const [d, setD] = useState<any>(initial);
  const set = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  return (
    <Sheet open onOpenChange={(o) => !o && onCancel()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto p-6">
        <SheetHeader className="p-0 mb-4"><SheetTitle>{title}</SheetTitle></SheetHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{renderForm(d, set)}</div>
        <SheetFooter className="mt-6 p-0">
          <Button variant="outline" onClick={onCancel}>取消</Button>
          <Button onClick={() => onSave(d)}>保存</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

// Helper for matter dropdowns (reused across entity pages)
export function MatterSelect({ value, onChange, matters }: {
  value: string | null; onChange: (v: string | null) => void;
  matters: { id: string; name: string }[];
}) {
  return (
    <Select value={value ?? "none"} onValueChange={(v) => onChange(v === "none" ? null : v)}>
      <SelectTrigger><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="none">— 不关联 —</SelectItem>
        {matters.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export { Field };
