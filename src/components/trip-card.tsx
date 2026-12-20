import Link from "next/link";
import { TripStatusBadge } from "@/components/status-badge";
import { paceLabels, type Trip } from "@/lib/types";

export function TripCard({ trip }: { trip: Trip }) {
  const dayCount = trip.days.length;

  return (
    <article className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-float">
      <Link href={`/trips/${trip.id}`} className="block">
        <div
          className={`relative h-32 bg-gradient-to-br ${trip.coverGradient} p-4`}
        >
          <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_20%_20%,white,transparent_45%)]" />
          <div className="relative flex items-start justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-white/70">
                {trip.origin} → {trip.destination}
              </p>
              <p className="mt-1 text-2xl font-semibold text-white">
                {trip.destination}
              </p>
            </div>
            <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
              {dayCount} 天 {dayCount - 1} 晚
            </span>
          </div>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <Link
            href={`/trips/${trip.id}`}
            className="line-clamp-1 text-[15px] font-semibold text-ink transition group-hover:text-brand-600"
          >
            {trip.title}
          </Link>
          <TripStatusBadge status={trip.status} />
        </div>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-muted">
          {trip.summary}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {trip.preferences.slice(0, 3).map((preference) => (
            <span
              key={preference}
              className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-ink-soft"
            >
              {preference}
            </span>
          ))}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-ink-soft">
            {paceLabels[trip.pace]}节奏
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
          <div>
            <p className="text-[11px] text-ink-muted">出行日期</p>
            <p className="mt-0.5 font-medium text-ink">
              {trip.startDate.slice(5).replace("-", "/")} -{" "}
              {trip.endDate.slice(5).replace("-", "/")}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-ink-muted">预算 · {trip.travelers} 人</p>
            <p className="mt-0.5 font-medium text-ink">
              ¥{trip.budget.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            创建于 {trip.createdAt.slice(0, 10)}
          </span>
          <div className="flex items-center gap-2">
            <Link
              href={`/planner?from=${trip.id}`}
              className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-ink-soft transition hover:border-slate-300 hover:text-ink"
            >
              重新生成
            </Link>
            <Link
              href={`/trips/${trip.id}`}
              className="rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
            >
              查看行程
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
