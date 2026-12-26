import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HomeActionDesk } from "@/components/home-action-desk";
import { HomeQuickEntry } from "@/components/home-quick-entry";
import { HomeScheduleCalendar } from "@/components/home-schedule-calendar";
import { PageHeader } from "@/components/page-bits";
import { buildHomeActionDesk } from "@/lib/home-action-desk";
import { useList } from "@/lib/db";
import { readRecentMatterVisits, selectRecentMatterItems } from "@/lib/recent-matters";
import { useDeadlineScheduleData } from "@/renderer/services/use-work-schedule-data";
import { useScheduleToday } from "@/renderer/services/use-schedule-today";

export const Route = createFileRoute("/_authenticated/")({
  component: Dashboard,
});

function Dashboard() {
  const today = useScheduleToday();
  const deadlineData = useDeadlineScheduleData(today);
  const mattersQuery = deadlineData.matters;
  const todosQuery = useList("todos");
  const risksQuery = useList("risks");
  const matters = mattersQuery.data ?? [];

  const model = buildHomeActionDesk({
    matters,
    todos: todosQuery.data ?? [],
    deadlines: deadlineData.deadlines.data ?? [],
    scheduleEntries: deadlineData.entries,
    risks: risksQuery.data ?? [],
    today,
  });
  const recentMatters = selectRecentMatterItems(readRecentMatterVisits(), matters);

  return (
    <div data-dashboard="home">
      <PageHeader
        title="今日行动"
        description={`今天是 ${today}。先处理最需要推进和不能错过的事项。`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/schedule">
                <CalendarDays />
                工作日程
              </Link>
            </Button>
            <HomeQuickEntry />
          </>
        }
      />
      <HomeScheduleCalendar />
      <HomeActionDesk
        model={model}
        recentMatters={recentMatters}
        loading={deadlineData.loading || todosQuery.isLoading || risksQuery.isLoading}
        errors={{
          matters: mattersQuery.isError,
          todos: todosQuery.isError,
          deadlines: deadlineData.failed,
          risks: risksQuery.isError,
        }}
        onRetry={(kind) => {
          if (kind === "deadlines") {
            deadlineData.queries
              .filter((query) => query.isError)
              .forEach((query) => void query.refetch());
            return;
          }
          const query = { matters: mattersQuery, todos: todosQuery, risks: risksQuery }[kind];
          void query.refetch();
        }}
      />
    </div>
  );
}
