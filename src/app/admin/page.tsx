import type { Metadata } from "next";
import { AdminRunsTable } from "@/components/admin-runs";
import { SiteFooter } from "@/components/site-footer";
import {
  adminMetrics,
  feedbacks,
  hotDestinations,
  scoreDistribution,
} from "@/lib/mock-data";
import { getServerSupabase, getServerUser } from "@/lib/supabase/server";
import type { PlannerRunRecord } from "@/lib/planner-service";

export const metadata: Metadata = {
  title: "运营后台 · 旅绘 AI",
};

async function loadRuns(): Promise<{
  runs: PlannerRunRecord[] | null;
  source: "db" | "local";
}> {
  const supabase = await getServerSupabase();
  if (supabase) {
    const user = await getServerUser();
    if (user) {
      const { data, error } = await supabase
        .from("planner_runs")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);

      if (!error) {
        const runs = (data ?? []).map((row) => ({
          id: row.id as string,
          taskId: row.task_id as string,
          planId: (row.plan_id as string | null) ?? null,
          destination: row.destination as string,
          provider: row.provider as string,
          model: (row.model as string | null) ?? undefined,
          mode: (row.mode as "real" | "mock" | null) ?? undefined,
          latencyMs: row.latency_ms as number,
          status: row.status as "成功" | "失败",
          errorCode: (row.error_code as PlannerRunRecord["errorCode"]) ?? undefined,
          errorMessage: (row.error_message as string | null) ?? undefined,
          retryable: (row.retryable as boolean | null) ?? undefined,
          attempt: row.attempt as number,
          createdAt: new Date(row.created_at as string).toLocaleString("zh-CN", {
            hour12: false,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          }),
          request: row.request as PlannerRunRecord["request"],
        }));
        return { runs, source: "db" };
      }
    }
  }

  return { runs: null, source: "local" };
}

const kpis = [
  {
    label: "今日规划任务",
    value: adminMetrics.todayRuns.toString(),
    trend: adminMetrics.trend.runs,
    hint: "较昨日",
    tone: "text-emerald-600",
  },
  {
    label: "生成成功率",
    value: `${adminMetrics.successRate}%`,
    trend: adminMetrics.trend.successRate,
    hint: "较昨日",
    tone: "text-emerald-600",
  },
  {
    label: "平均生成耗时",
    value: adminMetrics.averageLatency,
    trend: adminMetrics.trend.latency,
    hint: "较昨日",
    tone: "text-emerald-600",
  },
  {
    label: "失败任务",
    value: adminMetrics.failedRuns.toString(),
    trend: adminMetrics.trend.failedRuns,
    hint: "待重试",
    tone: "text-emerald-600",
  },
  {
    label: "今日导出",
    value: adminMetrics.exports.toString(),
    trend: "PDF 42 · 文本 21",
    hint: "分布",
    tone: "text-ink-muted",
  },
];

export default async function AdminPage() {
  const { runs, source } = await loadRuns();
  return (
    <>
      <section className="border-b border-slate-200/70 bg-white">
        <div className="container-page py-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand-600">
                Operations
              </p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                运营后台
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
                关注热门目的地、规划任务健康度与用户反馈，
                失败任务可以在这里排查并重试。
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-ink-muted">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              数据窗口：2026-12-17 · 每 5 分钟同步（模拟）
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="card p-4">
              <p className="text-xs text-ink-muted">{kpi.label}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-ink">
                {kpi.value}
              </p>
              <p className="mt-1.5 flex items-center gap-1 text-[11px]">
                <span className={kpi.tone}>{kpi.trend}</span>
                <span className="text-slate-400">{kpi.hint}</span>
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">热门目的地</h2>
              <span className="text-[11px] text-ink-muted">近 7 天生成量</span>
            </div>
            <ul className="mt-4 space-y-3.5">
              {hotDestinations.map((destination, index) => (
                <li key={destination.name}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-ink">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-medium ${
                          index === 0
                            ? "bg-brand-600 text-white"
                            : "bg-slate-100 text-ink-muted"
                        }`}
                      >
                        {index + 1}
                      </span>
                      {destination.name}
                    </span>
                    <span className="tabular-nums text-ink-muted">
                      {destination.runs} 次
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-500"
                      style={{ width: `${destination.share}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">用户反馈评分</h2>
              <span className="text-[11px] text-ink-muted">
                平均 {adminMetrics.feedbackScore} / 5
              </span>
            </div>
            <ul className="mt-4 space-y-3">
              {scoreDistribution.map((row) => {
                const total = scoreDistribution.reduce(
                  (sum, item) => sum + item.count,
                  0,
                );
                return (
                  <li key={row.score} className="flex items-center gap-3">
                    <span className="w-10 shrink-0 text-xs text-ink-muted">
                      {row.score} 星
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          row.score >= 4
                            ? "bg-emerald-500"
                            : row.score === 3
                              ? "bg-amber-400"
                              : "bg-rose-400"
                        }`}
                        style={{ width: `${(row.count / total) * 100}%` }}
                      />
                    </div>
                    <span className="w-10 shrink-0 text-right text-xs tabular-nums text-ink-muted">
                      {row.count}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
              <div>
                <p className="text-ink-muted">待处理反馈</p>
                <p className="mt-0.5 text-sm font-semibold text-ink">
                  {feedbacks.filter((item) => !item.handled).length} 条
                </p>
              </div>
              <div>
                <p className="text-ink-muted">外部信息源失败率</p>
                <p className="mt-0.5 text-sm font-semibold text-ink">2.1%</p>
              </div>
            </div>
          </div>
        </div>

        <AdminRunsTable initialRuns={runs} dbEnabled={source === "db"} />

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">用户反馈</h2>
              <span className="text-[11px] text-ink-muted">按时间倒序</span>
            </div>
            <ul className="mt-4 space-y-3">
              {feedbacks.map((feedback) => (
                <li
                  key={feedback.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-ink">
                        {feedback.destination}
                      </span>
                      <span className="text-[11px] text-amber-500">
                        {"★".repeat(feedback.score)}
                        <span className="text-slate-300">
                          {"★".repeat(5 - feedback.score)}
                        </span>
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] ${
                        feedback.handled
                          ? "bg-slate-100 text-ink-muted"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {feedback.handled ? "已处理" : "待处理"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                    {feedback.comment}
                  </p>
                  <p className="mt-1.5 text-[10px] text-slate-400">
                    {feedback.createdAt}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">服务健康度</h2>
              <span className="text-[11px] text-ink-muted">最近 1 小时</span>
            </div>
            <ul className="mt-4 space-y-3">
              {[
                { label: "模型调用成功率", value: "98.6%", width: "98.6%", tone: "bg-emerald-500" },
                { label: "结构化 JSON 校验通过率", value: "96.2%", width: "96.2%", tone: "bg-emerald-500" },
                { label: "外部信息源可用率", value: "91.4%", width: "91.4%", tone: "bg-amber-400" },
                { label: "任务重试率", value: "5.5%", width: "5.5%", tone: "bg-rose-400" },
              ].map((item) => (
                <li key={item.label}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-soft">{item.label}</span>
                    <span className="tabular-nums text-ink">{item.value}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${item.tone}`}
                      style={{ width: item.width }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-5 rounded-xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-ink-muted">
              提示：外部信息源失败时系统会自动降级为缓存 POI，并在任务日志中标记
              <span className="mx-1 rounded bg-white px-1.5 py-0.5 text-ink-soft">
                degraded
              </span>
              状态。
            </div>
          </div>
        </div>
      </section>

      <SiteFooter />
    </>
  );
}
