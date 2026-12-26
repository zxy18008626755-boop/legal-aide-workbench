import { useEffect, useState } from "react";
import { scheduleToday } from "./work-schedule-service";

/** Keep date-based views aligned after midnight and when returning to the app. */
export function useScheduleToday() {
  const [today, setToday] = useState(scheduleToday);
  useEffect(() => {
    const update = () => setToday(scheduleToday());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return today;
}
