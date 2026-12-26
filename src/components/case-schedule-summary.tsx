import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarClock, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CaseScheduleEditor } from "./case-schedule-editor";
import { useCaseScheduleData } from "@/renderer/services/use-work-schedule-data";
import { scheduleToday } from "@/renderer/services/work-schedule-service";
import type { CaseSchedulePlan } from "@/shared/case-schedule";

export function CaseScheduleSummary({ matterId }: { matterId: string }) {
  const [today, setToday] = useState(scheduleToday);
  const [editing, setEditing] = useState<CaseSchedulePlan | null>(null);
  const data = useCaseScheduleData(today);
  const plans = data.plans.filter((plan) => plan.matterId === matterId);
  useEffect(() => {
    const update = () => setToday(scheduleToday());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  return (
    <section
      data-case-schedule-summary
      className="my-4 overflow-hidden rounded-xl border border-primary/15 bg-card shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-primary/[0.035] px-4 py-3.5 sm:px-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <CalendarClock className="h-4 w-4 text-primary" /> 日历中的案件期限
        </h2>
        <Button asChild variant="ghost" size="sm">
          <Link to="/schedule" search={{ matter: matterId, kind: "deadline" }}>
            在日历中查看
            <ArrowRight />
          </Link>
        </Button>
      </div>
      {data.failed ? (
        <div role="alert" className="flex items-center justify-between gap-3 px-5 py-4 text-sm">
          <p>案件期限暂时未能完整加载。</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              data.queries.filter((query) => query.isError).forEach((query) => void query.refetch())
            }
          >
            重试
          </Button>
        </div>
      ) : data.loading ? (
        <p aria-busy="true" className="px-5 py-4 text-sm text-muted-foreground">
          正在核对起算信息与期限规则…
        </p>
      ) : plans.length ? (
        <div className="divide-y divide-border/60">
          {plans.map((plan) => (
            <div
              key={plan.id}
              data-case-schedule-summary-plan={plan.id}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5"
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {plan.stageName}
                  <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                    {plan.completed
                      ? "已处理"
                      : plan.suspended
                        ? "暂停，待核对"
                        : plan.dateOrigin === "manual"
                          ? "人工调整"
                          : "规则估算"}
                  </span>
                </p>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs leading-6 text-muted-foreground">
                  <span>
                    期限日期{" "}
                    <strong
                      data-case-schedule-summary-due
                      className="ml-1 font-medium tabular-nums text-primary"
                    >
                      {plan.dueDate ?? "待补充"}
                    </strong>
                  </span>
                  {plan.nextStageDate ? (
                    <span>
                      下一阶段预计{" "}
                      <strong className="ml-1 font-medium tabular-nums text-foreground">
                        {plan.nextStageDate}
                      </strong>{" "}
                      · {plan.nextStageName}
                    </span>
                  ) : null}
                </div>
                {plan.issues[0] ? (
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{plan.issues[0]}</p>
                ) : null}
              </div>
              <Button
                data-case-schedule-adjust={plan.id}
                variant="outline"
                size="sm"
                className="self-start sm:self-center"
                onClick={() => setEditing(plan)}
              >
                <PencilLine />
                查看 / 调整
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <p className="px-5 py-4 text-sm text-muted-foreground">
          选择当前案件阶段并填写实际起算日期后，期限会进入日历。
        </p>
      )}
      <CaseScheduleEditor plan={editing} onClose={() => setEditing(null)} />
    </section>
  );
}
