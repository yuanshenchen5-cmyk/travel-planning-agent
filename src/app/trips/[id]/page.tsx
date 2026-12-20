import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BudgetBreakdown } from "@/components/budget-breakdown";
import { DayTimeline } from "@/components/day-timeline";
import { SiteFooter } from "@/components/site-footer";
import { TripActions } from "@/components/trip-actions";
import { TripStatusBadge } from "@/components/status-badge";
import { getTripById } from "@/lib/mock-data";
import { getServerSupabase, getServerUser } from "@/lib/supabase/server";
import { paceLabels, type Trip } from "@/lib/types";

async function loadTrip(id: string): Promise<Trip | null> {
  const supabase = await getServerSupabase();
  if (supabase) {
    const user = await getServerUser();
    if (user) {
      const { data, error } = await supabase
        .from("trip_plans")
        .select("trip")
        .eq("id", id)
        .maybeSingle();

      if (!error) {
        const trip = data?.trip as Trip | undefined;
        if (trip?.id) return trip;
      }
    }
  }

  return getTripById(id) ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const trip = await loadTrip(id);
  return {
    title: trip ? `${trip.title} · 旅绘 AI` : "行程不存在 · 旅绘 AI",
  };
}

export default async function TripDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const trip = await loadTrip(id);

  if (!trip) {
    notFound();
  }

  const dayCount = trip.days.length;
  const startLabel = trip.startDate.slice(5).replace("-", " 月 ") + " 日";
  const endLabel = trip.endDate.slice(5).replace("-", " 月 ") + " 日";
  const perDayBudget = Math.round(trip.budget / dayCount);

  return (
    <>
      <div className="container-page pt-6">
        <nav className="flex items-center gap-2 text-xs text-ink-muted">
          <Link href="/history" className="hover:text-ink">
            我的行程库
          </Link>
          <span className="text-slate-300">/</span>
          <span className="text-ink">{trip.destination}</span>
        </nav>

        <header className="relative mt-4 overflow-hidden rounded-3xl border border-slate-200/80 bg-ink text-white">
          <div
            className={`absolute inset-0 bg-gradient-to-br ${trip.coverGradient} opacity-90`}
          />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_0%,rgba(255,255,255,0.35),transparent_60%)]" />
          <div className="relative flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] backdrop-blur">
                  {trip.origin} → {trip.destination}
                </span>
                <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] backdrop-blur">
                  {dayCount} 天 {dayCount - 1} 晚
                </span>
                <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] backdrop-blur">
                  {paceLabels[trip.pace]}节奏 · {trip.travelers} 人
                </span>
              </div>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                {trip.title}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/80">
                {trip.summary}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/80">
                <span>
                  {startLabel} — {endLabel}
                </span>
                <span>总预算 ¥{trip.budget.toLocaleString()}</span>
                <span>创建于 {trip.createdAt}</span>
              </div>
            </div>

            <div className="flex flex-col gap-3 lg:items-end">
              <div className="flex items-center gap-2">
                <TripStatusBadge status={trip.status} />
                <Link
                  href={`/planner?from=${trip.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-medium text-ink transition hover:bg-slate-100"
                >
                  重新生成
                </Link>
              </div>
              <TripActions tripId={trip.id} />
            </div>
          </div>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="space-y-4">
            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              {trip.days.map((day) => (
                <a
                  key={day.id}
                  href={`#${day.id}`}
                  className="shrink-0 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-ink-soft transition hover:border-brand-300 hover:text-brand-700"
                >
                  D{day.dayIndex} · {day.title.split(" ")[0]}
                </a>
              ))}
            </div>

            {trip.days.map((day) => (
              <div key={day.id} id={day.id} className="scroll-mt-24">
                <DayTimeline day={day} />
              </div>
            ))}

            <div className="card p-5">
              <h2 className="text-sm font-semibold text-ink">出行提示</h2>
              <ul className="mt-3 space-y-2">
                {trip.tips.map((tip) => (
                  <li
                    key={tip}
                    className="flex gap-2.5 text-xs leading-relaxed text-ink-soft"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24">
            <div className="card overflow-hidden">
              <div className="relative h-36 bg-gradient-to-br from-slate-100 via-white to-brand-50">
                <div className="absolute inset-0 grid-bg opacity-60" />
                <svg
                  viewBox="0 0 300 140"
                  className="absolute inset-0 h-full w-full"
                  aria-hidden
                >
                  <path
                    d="M40 100 C 80 40, 120 120, 165 66 S 240 40, 262 82"
                    fill="none"
                    stroke="rgba(99,102,241,0.65)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray="6 6"
                  />
                  {[
                    { x: 40, y: 100, label: "1" },
                    { x: 110, y: 74, label: "2" },
                    { x: 165, y: 66, label: "3" },
                    { x: 225, y: 55, label: "4" },
                    { x: 262, y: 82, label: "5" },
                  ].map((point) => (
                    <g key={point.label}>
                      <circle cx={point.x} cy={point.y} r="11" fill="white" />
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r="5.5"
                        fill="#4f46e5"
                      />
                    </g>
                  ))}
                </svg>
                <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2 py-1 text-[10px] text-ink-muted backdrop-blur">
                  路线概览（占位地图）
                </span>
              </div>
              <div className="p-4">
                <h3 className="text-sm font-semibold text-ink">行程信息</h3>
                <dl className="mt-3 space-y-2.5 text-xs">
                  {[
                    { label: "出发地", value: trip.origin },
                    { label: "目的地", value: trip.destination },
                    { label: "出行日期", value: `${trip.startDate} 至 ${trip.endDate}` },
                    { label: "出行人数", value: `${trip.travelers} 人` },
                    { label: "行程节奏", value: paceLabels[trip.pace] },
                    { label: "日均预算", value: `¥${perDayBudget.toLocaleString()}` },
                  ].map((row) => (
                    <div key={row.label} className="flex justify-between gap-3">
                      <dt className="text-ink-muted">{row.label}</dt>
                      <dd className="text-right font-medium text-ink">{row.value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {trip.preferences.map((preference) => (
                    <span
                      key={preference}
                      className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] text-brand-700"
                    >
                      {preference}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="card p-4">
              <h3 className="mb-3 text-sm font-semibold text-ink">预算拆分</h3>
              <BudgetBreakdown total={trip.budget} slices={trip.budgetSlices} />
            </div>

            <div className="card p-4">
              <h3 className="text-sm font-semibold text-ink">生成信息</h3>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-ink-muted">编排模型</dt>
                  <dd className="font-medium text-ink">gpt-4.1-mini</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">生成耗时</dt>
                  <dd className="font-medium text-ink">41.3s</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">校验 POI</dt>
                  <dd className="font-medium text-ink">28 个</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">结构化校验</dt>
                  <dd className="font-medium text-emerald-600">通过</dd>
                </div>
              </dl>
            </div>
          </aside>
        </div>
      </div>

      <div className="mt-12">
        <SiteFooter />
      </div>
    </>
  );
}
