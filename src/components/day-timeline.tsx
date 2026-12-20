import type { ItineraryDay, TripCategory } from "@/lib/types";

const weekdayNames = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const categoryStyles: Record<TripCategory, string> = {
  景点: "bg-sky-50 text-sky-700 ring-sky-200",
  美食: "bg-amber-50 text-amber-700 ring-amber-200",
  交通: "bg-slate-100 text-slate-600 ring-slate-200",
  住宿: "bg-violet-50 text-violet-700 ring-violet-200",
  体验: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  休息: "bg-teal-50 text-teal-700 ring-teal-200",
};

function formatDate(date: string) {
  const parsed = new Date(`${date}T00:00:00`);
  return {
    text: `${parsed.getMonth() + 1} 月 ${parsed.getDate()} 日`,
    weekday: weekdayNames[parsed.getDay()],
  };
}

export function DayTimeline({
  day,
  compact = false,
}: {
  day: ItineraryDay;
  compact?: boolean;
}) {
  const { text, weekday } = formatDate(day.date);

  return (
    <article className="card overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 text-white">
            <span className="text-[9px] uppercase tracking-widest opacity-80">Day</span>
            <span className="text-sm font-semibold leading-none">{day.dayIndex}</span>
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-ink">{day.title}</h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-ink-muted">
                {text} · {weekday}
              </span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">{day.summary}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-ink-muted">当日预算</p>
          <p className="text-sm font-semibold text-ink">
            ¥{day.dayBudget.toLocaleString()}
          </p>
        </div>
      </header>

      <ol className={`relative ${compact ? "px-5 py-3" : "px-5 py-4 sm:px-6"}`}>
        {day.items.map((item, index) => (
          <li key={item.id} className="relative flex gap-4 pb-4 last:pb-0">
            <div className="flex w-14 shrink-0 flex-col items-end pt-1">
              <span className="text-xs font-medium tabular-nums text-ink-soft">
                {item.startTime}
              </span>
              <span className="text-[11px] tabular-nums text-slate-400">
                {item.endTime}
              </span>
            </div>

            <div className="relative flex w-4 shrink-0 justify-center">
              <span
                className={`mt-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                  index === 0 ? "bg-brand-500" : "bg-slate-300"
                }`}
              />
              {index !== day.items.length - 1 && (
                <span className="absolute top-4 h-full w-px bg-slate-200" />
              )}
            </div>

            <div className="min-w-0 flex-1 rounded-xl bg-slate-50/70 px-3.5 py-2.5 transition hover:bg-slate-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="truncate text-sm font-medium text-ink">
                    {item.placeName}
                  </p>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ring-1 ring-inset ${
                      categoryStyles[item.category]
                    }`}
                  >
                    {item.category}
                  </span>
                </div>
                <span className="text-xs tabular-nums text-ink-muted">
                  {item.estimatedCost > 0
                    ? `¥${item.estimatedCost.toLocaleString()}`
                    : "免费"}
                </span>
              </div>
              {!compact && item.notes && (
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  {item.notes}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </article>
  );
}
