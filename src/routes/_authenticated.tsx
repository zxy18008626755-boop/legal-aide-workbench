import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { getNavItem } from "@/components/app-navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { GlobalSearch } from "@/components/global-search";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

export const Route = createFileRoute("/_authenticated")({
  component: AppLayout,
});

function AppLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const current = getNavItem(pathname);

  return (
    <SidebarProvider
      defaultOpen={false}
      style={{ "--sidebar-width-icon": "4.5rem" } as CSSProperties}
    >
      <div
        data-app-shell="compact"
        className="flex min-h-screen w-full bg-background text-foreground"
      >
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            data-app-utility-bar
            className="sticky top-0 z-20 border-b border-border/80 bg-card/95 backdrop-blur"
          >
            <div className="flex h-12 items-center gap-3 px-4 sm:px-5 lg:px-6">
              <SidebarTrigger className="-ml-1 h-8 w-8 text-muted-foreground hover:text-foreground" />
              <div className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                <span className="hidden sm:inline">{current.section} / </span>
                <strong className="font-semibold text-foreground">{current.title}</strong>
              </div>
              <GlobalSearch />
            </div>
          </header>
          <main className="min-w-0 flex-1 px-4 py-5 sm:px-5 lg:px-6">
            <div className="mx-auto w-full max-w-[1540px]">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
