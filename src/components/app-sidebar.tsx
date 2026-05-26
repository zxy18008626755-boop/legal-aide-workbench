import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard, FolderKanban, ClipboardList, AlarmClock,
  CheckSquare, FileText, Sparkles, Scale, ShieldAlert, MessagesSquare, Receipt, LogOut,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarFooter,
} from "@/components/ui/sidebar";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";

const groups = [
  {
    label: "工作区",
    items: [
      { title: "首页仪表盘", to: "/", icon: LayoutDashboard },
      { title: "项目 / 案件", to: "/projects", icon: FolderKanban },
      { title: "工作日志", to: "/worklogs", icon: ClipboardList },
      { title: "法律时限", to: "/deadlines", icon: AlarmClock },
      { title: "待办事项", to: "/todos", icon: CheckSquare },
      { title: "文书成果", to: "/documents", icon: FileText },
    ],
  },
  {
    label: "扩展台账",
    items: [
      { title: "风险事项", to: "/risks", icon: ShieldAlert },
      { title: "沟通记录", to: "/communications", icon: MessagesSquare },
      { title: "费用报销", to: "/expenses", icon: Receipt },
    ],
  },
  {
    label: "辅助",
    items: [{ title: "AI 生成中心", to: "/ai", icon: Sparkles }],
  },
];

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user, signOut } = useAuth();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2 px-2 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <Scale className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="font-serif text-base font-semibold text-sidebar-foreground">律师工作台</div>
            <div className="text-[11px] text-sidebar-foreground/60">综合工作台账系统</div>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((g) => (
          <SidebarGroup key={g.label}>
            <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {g.items.map((it) => (
                  <SidebarMenuItem key={it.to}>
                    <SidebarMenuButton asChild isActive={pathname === it.to}>
                      <Link to={it.to} className="flex items-center gap-2">
                        <it.icon className="h-4 w-4" />
                        <span>{it.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <div className="px-2 py-2 space-y-2">
          <div className="text-[11px] text-sidebar-foreground/60 truncate" title={user?.email ?? ""}>
            {user?.email}
          </div>
          <Button size="sm" variant="ghost" className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent" onClick={signOut}>
            <LogOut className="h-4 w-4" />退出登录
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
