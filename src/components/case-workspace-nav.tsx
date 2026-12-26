import { Link } from "@tanstack/react-router";
import { CalendarRange, FileUp, LayoutDashboard, Workflow } from "lucide-react";
import { cn } from "@/lib/utils";

export function CaseWorkspaceNav({
  matterId,
  currentPath,
  showMajorEvents,
}: {
  matterId: string;
  currentPath: string;
  showMajorEvents: boolean;
}) {
  const items = [
    { label: "案件总览", path: "/case-overview", icon: LayoutDashboard },
    { label: "期限时间轴", path: "/case-timeline", icon: Workflow },
    { label: "文件材料", path: "/case-files", icon: FileUp },
    { label: "重大事项", path: "/case-major-events", icon: CalendarRange },
  ] as const;
  const visibleItems = items.filter(
    (item) => item.path !== "/case-major-events" || showMajorEvents,
  );

  return (
    <nav
      aria-label="案件工作区"
      data-case-workspace-nav
      data-case-context-id={matterId}
      className="mb-4 overflow-x-auto border-b border-border"
    >
      <div className="flex min-w-max gap-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isCurrent = currentPath === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              search={{ matterId }}
              aria-current={isCurrent ? "page" : undefined}
              data-case-context-link={item.path}
              className={cn(
                "flex h-10 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors",
                isCurrent
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
