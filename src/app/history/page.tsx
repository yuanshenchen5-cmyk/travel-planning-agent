import type { Metadata } from "next";
import Link from "next/link";
import { HistoryList } from "@/components/history-list";
import { SiteFooter } from "@/components/site-footer";
import { trips as localTrips } from "@/lib/mock-data";
import { getServerSupabase, getServerUser } from "@/lib/supabase/server";
import type { Trip } from "@/lib/types";

export const metadata: Metadata = {
  title: "我的行程库 · 旅绘 AI",
};

async function loadTrips(): Promise<{ trips: Trip[]; source: "db" | "local" }> {
  const supabase = await getServerSupabase();
  if (supabase) {
    const user = await getServerUser();
    if (user) {
      const { data, error } = await supabase
        .from("trip_plans")
        .select("trip")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);

      if (!error) {
        return {
          trips: (data ?? [])
            .map((row) => row.trip as Trip)
            .filter((trip) => Boolean(trip?.id)),
          source: "db",
        };
      }
    }
  }

  return { trips: localTrips, source: "local" };
}

export default async function HistoryPage() {
  const { trips, source } = await loadTrips();
  const user = await getServerUser();
  const isAnonymous = Boolean(user?.is_anonymous);
  const savedCount = trips.filter((trip) => trip.status !== "draft").length;
  const exportedCount = trips.filter((trip) => trip.status === "exported").length;
  const totalDays = trips.reduce((sum, trip) => sum + trip.days.length, 0);

  return (
    <>
      <section className="border-b border-slate-200/70 bg-white">
        <div className="container-page py-10">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand-600">
                My Trips
              </p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                我的行程库
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
                所有生成过的旅行计划都在这里：可以重新打开继续调整，
                也可以按原条件重新生成一份新版本。
              </p>
              <p
                className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] ${
                  source === "db"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    source === "db" ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {source === "db"
                  ? isAnonymous
                    ? "游客模式 · 数据保存在当前临时身份"
                    : "数据来自 Supabase · 当前账号专属"
                  : "本地演示数据 · 未登录或未配置 Supabase"}
              </p>

              {isAnonymous && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3">
                  <p className="text-[11px] leading-relaxed text-sky-800">
                    当前是游客身份。注销、清理浏览器或更换设备后将无法找回这些行程；
                    注册账号后，当前行程会保留，之后新建的行程也会长期保存。
                  </p>
                  <Link
                    href="/login?next=/history"
                    className="shrink-0 rounded-full bg-sky-600 px-3.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-sky-700"
                  >
                    注册账号保留行程
                  </Link>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              {[
                { label: "已保存", value: `${savedCount} 份` },
                { label: "已导出", value: `${exportedCount} 份` },
                { label: "累计天数", value: `${totalDays} 天` },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5"
                >
                  <p className="text-[11px] text-ink-muted">{item.label}</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">
                    {item.value}
                  </p>
                </div>
              ))}
              <Link href="/planner" className="btn-primary !px-4 !py-2.5 !text-xs">
                新建行程
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-8">
        <HistoryList trips={trips} />
      </section>

      <SiteFooter />
    </>
  );
}
