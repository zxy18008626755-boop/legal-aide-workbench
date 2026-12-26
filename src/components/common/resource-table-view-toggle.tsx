import { ListFilter, TableProperties } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ResourceTableViewMode } from "@/lib/resource-table-view";

export function ResourceTableViewToggle({
  mode,
  onModeChange,
}: {
  mode: ResourceTableViewMode;
  onModeChange: (mode: ResourceTableViewMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="表格显示字段"
      data-resource-table-view-toggle
      className="inline-flex rounded-md border border-border bg-card p-0.5"
    >
      <Button
        type="button"
        size="sm"
        variant={mode === "focus" ? "secondary" : "ghost"}
        aria-pressed={mode === "focus"}
        data-resource-table-view-option="focus"
        className="h-[45px] rounded-r-none px-3"
        onClick={() => onModeChange("focus")}
      >
        <ListFilter className="h-4 w-4" />
        聚焦
      </Button>
      <Button
        type="button"
        size="sm"
        variant={mode === "full" ? "secondary" : "ghost"}
        aria-pressed={mode === "full"}
        data-resource-table-view-option="full"
        className="h-[45px] rounded-l-none px-3"
        onClick={() => onModeChange("full")}
      >
        <TableProperties className="h-4 w-4" />
        完整
      </Button>
    </div>
  );
}
