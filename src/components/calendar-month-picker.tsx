import { useId, useState, type FormEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { selectScheduleMonth } from "@/renderer/services/work-schedule-service";
import { cn } from "@/lib/utils";

const months = [
  "一月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "十一月",
  "十二月",
];

export function CalendarMonthPicker({
  date,
  onSelect,
  scope,
  compact = false,
}: {
  date: string;
  onSelect: (date: string) => void;
  scope: "home" | "schedule";
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [yearText, setYearText] = useState(date.slice(0, 4));
  const id = useId();
  const year = Number(yearText);
  const validYear = /^\d{1,4}$/.test(yearText) && year >= 1 && year <= 9999;
  const currentYear = Number(date.slice(0, 4));
  const currentMonth = Number(date.slice(5, 7));
  function changeOpen(next: boolean) {
    if (next) setYearText(date.slice(0, 4));
    setOpen(next);
  }
  function selectMonth(month: number) {
    if (!validYear) return;
    onSelect(selectScheduleMonth(date, year, month));
    setOpen(false);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    selectMonth(currentMonth);
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-calendar-month-picker={scope}
          aria-label={`选择年月，当前 ${currentYear} 年 ${currentMonth} 月`}
          title="点击快速选择年月"
          className={cn(
            "group -ml-1 inline-flex min-h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-md px-1 text-left font-semibold tabular-nums outline-none transition-colors hover:bg-primary/5 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring",
            compact ? "text-sm" : "text-lg",
          )}
        >
          <span>
            {compact
              ? `${date.slice(0, 4)} / ${date.slice(5, 7)}`
              : `${currentYear} 年 ${currentMonth} 月`}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        data-calendar-month-popover={scope}
        aria-label="选择年月"
        align="start"
        sideOffset={8}
        collisionPadding={16}
        className="w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border-border/80 p-0 shadow-xl"
      >
        <form onSubmit={submit}>
          <div className="border-b border-border/70 bg-secondary/40 px-4 pb-3 pt-4">
            <p className="mb-3 text-[11px] tracking-[0.16em] text-primary/80">选择年月</p>
            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                data-calendar-year-step="previous"
                aria-label="上一年"
                disabled={!validYear || year === 1}
                onClick={() => setYearText(String(year - 1))}
              >
                <ChevronLeft />
              </Button>
              <div className="flex min-w-0 items-center justify-center gap-1">
                <label htmlFor={id} className="sr-only">
                  年份
                </label>
                <Input
                  id={id}
                  data-calendar-year
                  value={yearText}
                  inputMode="numeric"
                  maxLength={4}
                  aria-invalid={!validYear}
                  aria-describedby={`${id}-hint`}
                  onChange={(event) => setYearText(event.target.value)}
                  onFocus={(event) => event.target.select()}
                  className="h-10 w-20 border-transparent bg-transparent px-1 text-center font-serif !text-xl tabular-nums shadow-none hover:border-border focus-visible:border-border"
                />
                <span className="text-xs text-muted-foreground">年</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                data-calendar-year-step="next"
                aria-label="下一年"
                disabled={!validYear || year === 9999}
                onClick={() => setYearText(String(year + 1))}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 p-4" role="group" aria-label="月份">
            {months.map((label, index) => {
              const month = index + 1;
              const selected = validYear && year === currentYear && month === currentMonth;
              return (
                <button
                  key={label}
                  type="button"
                  data-calendar-pick-month={month}
                  aria-label={validYear ? `${year} 年 ${month} 月` : label}
                  aria-pressed={selected}
                  disabled={!validYear}
                  onClick={() => selectMonth(month)}
                  className={cn(
                    "min-h-10 cursor-pointer rounded-md border border-transparent px-2 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
                    selected
                      ? "bg-primary font-medium text-primary-foreground shadow-sm"
                      : "bg-muted/30 hover:border-primary/15 hover:bg-primary/5 hover:text-primary",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p
            id={`${id}-hint`}
            aria-live="polite"
            className={cn(
              "border-t border-border/60 px-4 py-3 text-[11px] leading-5",
              validYear ? "text-muted-foreground" : "text-destructive",
            )}
          >
            {validYear ? "输入年份，选择月份即可跳转。" : "请输入 1 至 9999 之间的年份。"}
          </p>
        </form>
      </PopoverContent>
    </Popover>
  );
}
