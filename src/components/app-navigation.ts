import {
  AlarmClock,
  Archive,
  BadgeDollarSign,
  CalendarRange,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  FileText,
  FileUp,
  FolderKanban,
  HandCoins,
  Landmark,
  LayoutDashboard,
  Megaphone,
  MessageSquareText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UsersRound,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export interface AppNavigationItem {
  title: string;
  to: string;
  icon: LucideIcon;
}

export interface AppNavigationGroup {
  label: string;
  items: AppNavigationItem[];
}

export const navGroups: AppNavigationGroup[] = [
  {
    label: "日常工作",
    items: [
      { title: "工作台", to: "/", icon: LayoutDashboard },
      { title: "工作日程", to: "/schedule", icon: CalendarDays },
      { title: "案件工作台", to: "/case-overview", icon: Landmark },
      { title: "案件名册", to: "/projects", icon: FolderKanban },
      { title: "待办时限", to: "/deadlines", icon: AlarmClock },
      { title: "任务清单", to: "/todos", icon: CheckSquare },
    ],
  },
  {
    label: "案件材料",
    items: [
      { title: "阶段时间轴", to: "/case-timeline", icon: Workflow },
      { title: "重大事项时间轴", to: "/case-major-events", icon: CalendarRange },
      { title: "材料卷宗", to: "/case-files", icon: FileUp },
      { title: "文书中心", to: "/documents", icon: FileText },
      { title: "债权审查", to: "/claims", icon: UsersRound },
      { title: "资产台账", to: "/assets", icon: Archive },
      { title: "通知送达", to: "/notices", icon: Megaphone },
    ],
  },
  {
    label: "经营与风控",
    items: [
      { title: "风险事项", to: "/risks", icon: ShieldAlert },
      { title: "费用代理账", to: "/agent-fees", icon: HandCoins },
      { title: "费用报销", to: "/expenses", icon: BadgeDollarSign },
      { title: "工作日志", to: "/worklogs", icon: ClipboardList },
      { title: "沟通记录", to: "/communications", icon: MessageSquareText },
    ],
  },
  {
    label: "智能辅助",
    items: [
      { title: "AI 工作台", to: "/ai", icon: Sparkles },
      { title: "系统健康", to: "/system-health", icon: ShieldCheck },
    ],
  },
];

export interface PrimaryNavigationItem extends AppNavigationItem {
  shortTitle: string;
  routes: string[];
}

export const primaryNavItems: PrimaryNavigationItem[] = [
  { title: "今日", shortTitle: "今", to: "/", icon: LayoutDashboard, routes: ["/"] },
  {
    title: "案件",
    shortTitle: "案",
    to: "/case-overview",
    icon: Landmark,
    routes: [
      "/case-overview",
      "/projects",
      "/case-flow",
      "/case-timeline",
      "/case-major-events",
      "/case-files",
      "/claims",
      "/assets",
      "/notices",
    ],
  },
  {
    title: "任务",
    shortTitle: "任",
    to: "/todos",
    icon: CheckSquare,
    routes: ["/todos", "/schedule", "/deadlines", "/risks", "/worklogs", "/communications"],
  },
  {
    title: "知识",
    shortTitle: "知",
    to: "/documents",
    icon: FileText,
    routes: ["/documents", "/ai"],
  },
  {
    title: "财务",
    shortTitle: "财",
    to: "/agent-fees",
    icon: HandCoins,
    routes: ["/agent-fees", "/expenses"],
  },
];

export function isPrimaryNavActive(pathname: string, item: PrimaryNavigationItem) {
  return item.routes.some((route) =>
    route === "/" ? pathname === "/" : pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function getNavItem(pathname: string) {
  const items = navGroups.flatMap((group) =>
    group.items.map((item) => ({ ...item, section: group.label })),
  );

  return (
    items.find((item) => (item.to === "/" ? pathname === "/" : pathname === item.to)) ??
    items.find((item) => item.to !== "/" && pathname.startsWith(`${item.to}/`)) ??
    items[0]
  );
}
