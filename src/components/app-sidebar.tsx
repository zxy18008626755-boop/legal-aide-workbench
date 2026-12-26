import { Link, useRouterState } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import {
  isPrimaryNavActive,
  navGroups,
  primaryNavItems,
  type PrimaryNavigationItem,
} from "@/components/app-navigation";
import { BrandIdentity } from "@/components/brand-identity";
import { CASE_CONTEXT_CHANGE_EVENT, isCaseWorkspacePath, readMatterId } from "@/lib/case-context";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

export function AppSidebar() {
  const location = useRouterState({ select: (state) => state.location });
  const pathname = location.pathname;
  const [matterId, setMatterId] = useState(() => readMatterId(location.searchStr));

  useEffect(() => {
    const syncMatterId = () => setMatterId(readMatterId());
    syncMatterId();
    window.addEventListener(CASE_CONTEXT_CHANGE_EVENT, syncMatterId);
    window.addEventListener("popstate", syncMatterId);
    return () => {
      window.removeEventListener(CASE_CONTEXT_CHANGE_EVENT, syncMatterId);
      window.removeEventListener("popstate", syncMatterId);
    };
  }, [location.searchStr]);

  return (
    <Sidebar collapsible="icon" className="overflow-hidden border-r border-sidebar-border/80">
      <SidebarHeader className="border-b border-sidebar-border/80 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:p-2">
        <div className="flex min-w-0 items-center gap-3 px-2 py-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <BrandIdentity collapsible />
        </div>
      </SidebarHeader>
      <SidebarContent className="px-2 py-3 group-data-[collapsible=icon]:py-2">
        <div data-app-rail className="hidden group-data-[collapsible=icon]:block">
          <SidebarMenu className="gap-1.5">
            {primaryNavItems.map((item) => (
              <SidebarMenuItem key={item.to}>
                <SidebarMenuButton
                  asChild
                  isActive={isPrimaryNavActive(pathname, item)}
                  tooltip={item.title}
                  className="mx-auto h-11 w-11 justify-center rounded-md px-0 group-data-[collapsible=icon]:!size-11 group-data-[collapsible=icon]:!p-0"
                >
                  {matterId && item.title === "案件" ? (
                    <Link to="/case-overview" search={{ matterId }} aria-label={item.title}>
                      <PrimaryRailLabel item={item} />
                    </Link>
                  ) : (
                    <Link to={item.to} aria-label={item.title}>
                      <PrimaryRailLabel item={item} />
                    </Link>
                  )}
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </div>

        <div className="group-data-[collapsible=icon]:hidden">
          {navGroups.map((group) => (
            <SidebarGroup key={group.label} className="px-0 py-1.5">
              <SidebarGroupLabel className="h-7 px-2 text-[11px] font-semibold text-sidebar-foreground/50">
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-1">
                  {group.items.map((item) => {
                    const content = (
                      <>
                        <item.icon className="h-4 w-4" />
                        <span>{item.title}</span>
                      </>
                    );

                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton
                          asChild
                          isActive={
                            item.to === "/" ? pathname === "/" : pathname.startsWith(item.to)
                          }
                          tooltip={item.title}
                          className="h-9 gap-3 px-2.5 text-[13px] font-medium"
                        >
                          {matterId && isCaseWorkspacePath(item.to) ? (
                            <Link to={item.to} search={{ matterId }}>
                              {content}
                            </Link>
                          ) : (
                            <Link to={item.to}>{content}</Link>
                          )}
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </div>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border/80 p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="系统健康"
              className="h-10 justify-center group-data-[collapsible=icon]:!size-10"
            >
              <Link to="/system-health" aria-label="系统健康">
                <ShieldCheck className="h-4 w-4" />
                <span className="group-data-[collapsible=icon]:hidden">系统健康</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

function PrimaryRailLabel({ item }: { item: PrimaryNavigationItem }) {
  return (
    <span className="flex flex-col items-center gap-0.5">
      <item.icon className="h-4 w-4" />
      <span className="text-[10px] leading-none">{item.title}</span>
    </span>
  );
}
