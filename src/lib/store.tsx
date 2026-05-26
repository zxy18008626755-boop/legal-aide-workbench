// Local storage data store for the lawyer workbench MVP.
// Uses React context + localStorage. No backend.
import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";

export type ID = string;

export type ProjectType =
  | "破产" | "清算" | "重整" | "诉讼" | "仲裁" | "执行"
  | "合同审查" | "法律顾问" | "专项服务" | "其他";

export const PROJECT_TYPES: ProjectType[] = [
  "破产","清算","重整","诉讼","仲裁","执行","合同审查","法律顾问","专项服务","其他",
];

export interface Project {
  id: ID;
  name: string;
  type: ProjectType;
  client: string;
  opponent: string;
  authority: string;     // 法院/仲裁委/政府部门
  caseNumber: string;
  stage: string;         // 当前阶段
  owner: string;         // 负责人
  assistants: string;    // 协办人
  startDate: string;
  status: "进行中" | "暂停" | "已结案" | "归档";
  notes: string;
}

export interface WorkLog {
  id: ID;
  date: string;
  projectId: ID | "";
  workType: string;
  content: string;
  handler: string;
  participants: string;
  hours: number;
  output: string;
  nextStep: string;
  done: boolean;
  billable: boolean;
  outOfScope: boolean;
}

export interface Deadline {
  id: ID;
  projectId: ID | "";
  matter: string;          // 时限事项
  basis: string;           // 起算依据
  startDate: string;       // 起算日期
  days: number;            // 期限天数
  dueDate: string;         // 截止日期
  remindDate: string;
  responsible: string;
  status: "待处理" | "进行中" | "已完成" | "已延期";
  risk: "高" | "中" | "低";
  refDoc: string;
  confirmed: boolean;
}

export interface Todo {
  id: ID;
  projectId: ID | "";
  title: string;
  source: string;          // 来源
  responsible: string;
  collaborator: string;
  priority: "高" | "中" | "低";
  dueDate: string;
  blocker: string;
  nextAction: string;
  status: "待处理" | "进行中" | "已完成" | "已搁置";
}

export interface DocOutput {
  id: ID;
  projectId: ID | "";
  fileName: string;
  fileType: string;
  author: string;          // 起草人
  reviser: string;         // 修改人
  date: string;            // 形成日期
  version: string;
  sentTo: string;
  link: string;
  sent: boolean;
  notes: string;
}

interface DB {
  projects: Project[];
  worklogs: WorkLog[];
  deadlines: Deadline[];
  todos: Todo[];
  docs: DocOutput[];
}

const STORAGE_KEY = "lawyer-workbench-v1";

const uid = () => Math.random().toString(36).slice(2, 10);
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d: string, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x.toISOString().slice(0, 10);
};

function seed(): DB {
  const p1: Project = {
    id: uid(), name: "宏远建筑破产清算案", type: "破产", client: "宏远建筑有限公司管理人",
    opponent: "—", authority: "市中级人民法院", caseNumber: "(2025)X破1号",
    stage: "债权申报", owner: "张律师", assistants: "李助理", startDate: addDays(today(), -45),
    status: "进行中", notes: "管理人指定后第一次债权人会议筹备中。",
  };
  const p2: Project = {
    id: uid(), name: "海川科技合同纠纷仲裁", type: "仲裁", client: "海川科技股份有限公司",
    opponent: "鼎信网络科技有限公司", authority: "上海国际仲裁中心", caseNumber: "SHIAC-2025-0218",
    stage: "举证阶段", owner: "张律师", assistants: "王助理", startDate: addDays(today(), -20),
    status: "进行中", notes: "争议金额 480 万元。",
  };
  const p3: Project = {
    id: uid(), name: "盛达集团常年法律顾问", type: "法律顾问", client: "盛达集团",
    opponent: "—", authority: "—", caseNumber: "—",
    stage: "合同审查 / 日常咨询", owner: "张律师", assistants: "—", startDate: addDays(today(), -200),
    status: "进行中", notes: "顾问期至年底,本月已审合同 6 份。",
  };
  return {
    projects: [p1, p2, p3],
    worklogs: [
      { id: uid(), date: today(), projectId: p1.id, workType: "会议", content: "与管理人沟通债权审查口径",
        handler: "张律师", participants: "李助理", hours: 1.5, output: "会议纪要", nextStep: "形成审查标准初稿",
        done: true, billable: true, outOfScope: false },
      { id: uid(), date: addDays(today(), -1), projectId: p2.id, workType: "文书", content: "起草《代理意见》初稿",
        handler: "张律师", participants: "—", hours: 3, output: "代理意见 v1", nextStep: "内部复核",
        done: false, billable: true, outOfScope: false },
    ],
    deadlines: [
      { id: uid(), projectId: p2.id, matter: "提交举证材料", basis: "仲裁庭通知",
        startDate: addDays(today(), -10), days: 15, dueDate: addDays(today(), 5),
        remindDate: addDays(today(), 2), responsible: "张律师", status: "进行中",
        risk: "高", refDoc: "举证通知书", confirmed: true },
      { id: uid(), projectId: p1.id, matter: "债权申报截止", basis: "公告",
        startDate: addDays(today(), -30), days: 45, dueDate: addDays(today(), 15),
        remindDate: addDays(today(), 10), responsible: "李助理", status: "待处理",
        risk: "中", refDoc: "破产公告", confirmed: true },
      { id: uid(), projectId: p2.id, matter: "提交管辖权异议", basis: "受理通知",
        startDate: addDays(today(), -20), days: 15, dueDate: addDays(today(), -2),
        remindDate: addDays(today(), -5), responsible: "张律师", status: "已完成",
        risk: "高", refDoc: "受理通知书", confirmed: true },
    ],
    todos: [
      { id: uid(), projectId: p1.id, title: "整理债权申报表清单", source: "管理人要求",
        responsible: "李助理", collaborator: "张律师", priority: "高", dueDate: addDays(today(), 2),
        blocker: "等待财务资料", nextAction: "催财务", status: "进行中" },
      { id: uid(), projectId: p3.id, title: "审查《采购框架协议》", source: "客户邮件",
        responsible: "张律师", collaborator: "—", priority: "中", dueDate: addDays(today(), 1),
        blocker: "—", nextAction: "出具审查意见", status: "待处理" },
    ],
    docs: [
      { id: uid(), projectId: p2.id, fileName: "代理意见_v1.docx", fileType: "代理意见",
        author: "张律师", reviser: "—", date: today(), version: "v1",
        sentTo: "内部", link: "", sent: false, notes: "待复核" },
      { id: uid(), projectId: p3.id, fileName: "采购合同审查意见_v2.pdf", fileType: "审查意见",
        author: "张律师", reviser: "张律师", date: addDays(today(), -3), version: "v2",
        sentTo: "盛达法务部", link: "", sent: true, notes: "已发送" },
    ],
  };
}

function load(): DB {
  if (typeof window === "undefined") return { projects: [], worklogs: [], deadlines: [], todos: [], docs: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const s = seed();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
      return s;
    }
    return JSON.parse(raw);
  } catch {
    return { projects: [], worklogs: [], deadlines: [], todos: [], docs: [] };
  }
}

interface StoreCtx {
  db: DB;
  setDb: (updater: (prev: DB) => DB) => void;
  reset: () => void;
}

const Ctx = createContext<StoreCtx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDbState] = useState<DB>({ projects: [], worklogs: [], deadlines: [], todos: [], docs: [] });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setDbState(load());
    setHydrated(true);
  }, []);

  const setDb = useCallback((updater: (prev: DB) => DB) => {
    setDbState((prev) => {
      const next = updater(prev);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setDbState(load());
  }, []);

  if (!hydrated) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">加载中…</div>;
  }

  return <Ctx.Provider value={{ db, setDb, reset }}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore must be inside StoreProvider");
  return v;
}

export const utils = { uid, today, addDays };

export function daysUntil(date: string): number {
  if (!date) return Infinity;
  const a = new Date(date + "T00:00:00").getTime();
  const b = new Date(today() + "T00:00:00").getTime();
  return Math.round((a - b) / (1000 * 60 * 60 * 24));
}

export function deadlineBucket(d: Deadline): { label: string; tone: "destructive" | "warning" | "info" | "muted" | "success" } {
  if (d.status === "已完成") return { label: "已完成", tone: "success" };
  const n = daysUntil(d.dueDate);
  if (n < 0) return { label: `逾期 ${Math.abs(n)} 天`, tone: "destructive" };
  if (n <= 3) return { label: `3 日内`, tone: "destructive" };
  if (n <= 7) return { label: `7 日内`, tone: "warning" };
  if (n <= 15) return { label: `15 日内`, tone: "info" };
  return { label: `${n} 天后`, tone: "muted" };
}
