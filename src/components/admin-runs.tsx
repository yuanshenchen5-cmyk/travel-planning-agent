"use client";

import { useEffect, useState } from "react";
import { RunStatusBadge } from "@/components/status-badge";
import {
  PLANNER_ENDPOINTS,
  ensurePlannerRunsSeeded,
  listPlannerRuns,
  retryPlanTask,
  toPlannerFailure,
  type PlannerRunRecord,
} from "@/lib/planner-service";

type RunFilter = "全部" | "失败";

export function AdminRunsTable({
  initialRuns = null,
  dbEnabled = false,
}: {
  initialRuns?: PlannerRunRecord[] | null;
  dbEnabled?: boolean;
}) {
  const [runs, setRuns] = useState<PlannerRunRecord[] | null>(
    dbEnabled ? initialRuns : null,
  );
  const [filter, setFilter] = useState<RunFilter>("全部");
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (dbEnabled) {
      if (initialRuns !== null) {
        setRuns(initialRuns);
      } else {
        void refresh();
      }
      return;
    }
    setRuns(ensurePlannerRunsSeeded());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dbEnabled, initialRuns]);

  async function refresh() {
    if (dbEnabled) {
      const { fetchRunsFromDb } = await import("@/lib/supabase/db");
      const dbRuns = await fetchRunsFromDb();
      setRuns(dbRuns ?? listPlannerRuns());
      return;
    }
    setRuns(listPlannerRuns());
  }

  async function handleRetry(run: PlannerRunRecord) {
    if (retryingId) return;
    setRetryingId(run.id);
    setNotice("");
    try {
      const result = await retryPlanTask(
        run.taskId,
        run.request,
        run.mode ?? "mock",
      );
      if (result.deduped) {
        setNotice(
          `该任务已生成过计划（幂等命中），未重复创建：${result.planId}。`,
        );
      } else {
        setNotice(
          `重试成功：任务 ${run.taskId} 第 ${result.run.attempt} 次尝试，已生成计划 ${result.planId}。`,
        );
      }
    } catch (error) {
      const failure = toPlannerFailure(error);
      setNotice(`重试失败：${failure.message}（${failure.code}）`);
    } finally {
      setRetryingId(null);
      await refresh();
    }
  }

  const recoveredTaskIds = new Set(
    (runs ?? [])
      .filter((run) => run.status === "成功")
      .map((run) => run.taskId),
  );

  const visibleRuns =
    runs === null
      ? null
      : filter === "全部"
        ? runs
        : runs.filter((run) => run.status === "失败");

  return (
    <div className="card mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">规划任务日志</h2>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            {dbEnabled ? "读取 Supabase planner_runs · 当前账号" : "读取浏览器本地的 planner_runs"} ·{" "}
            {PLANNER_ENDPOINTS.plannerRuns} · 共 {runs?.length ?? 0} 条
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {(["全部", "失败"] as RunFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-full px-3 py-1 text-[11px] transition ${
                filter === tab
                  ? "bg-ink text-white"
                  : "border border-slate-200 text-ink-muted hover:border-slate-300"
              }`}
            >
              {tab}
            </button>
          ))}
          <button
            type="button"
            onClick={refresh}
            className="rounded-full border border-slate-200 px-3 py-1 text-[11px] text-ink-soft transition hover:border-slate-300"
          >
            刷新
          </button>
        </div>
      </div>

      {notice && (
        <p className="border-b border-slate-100 bg-brand-50/60 px-5 py-2.5 text-[11px] text-brand-700">
          {notice}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wide text-ink-muted">
              <th className="px-5 py-3 font-medium">任务 ID</th>
              <th className="px-4 py-3 font-medium">目的地</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">模型</th>
              <th className="px-4 py-3 font-medium">耗时</th>
              <th className="px-4 py-3 font-medium">尝试</th>
              <th className="px-4 py-3 font-medium">创建时间</th>
              <th className="px-5 py-3 font-medium">错误信息 / 操作</th>
            </tr>
          </thead>
          <tbody>
            {visibleRuns === null && (
              <tr>
                <td
                  colSpan={8}
                  className="px-5 py-10 text-center text-xs text-ink-muted"
                >
                  正在读取本地运行记录…
                </td>
              </tr>
            )}

            {visibleRuns?.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="px-5 py-10 text-center text-xs text-ink-muted"
                >
                  暂无运行记录，去{" "}
                  <a href="/planner" className="font-medium text-brand-600">
                    规划页
                  </a>{" "}
                  生成一次行程后即可看到。
                </td>
              </tr>
            )}

            {visibleRuns?.map((run) => (
              <tr
                key={run.id}
                className="border-b border-slate-50 last:border-0 align-top hover:bg-slate-50/60"
              >
                <td className="px-5 py-3.5">
                  <span className="block font-mono text-xs text-ink-soft">
                    {run.taskId}
                  </span>
                  <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                    {run.planId ? `plan · ${run.planId}` : "未生成计划"}
                  </span>
                </td>
                <td className="px-4 py-3.5 text-xs font-medium text-ink">
                  {run.destination}
                </td>
                <td className="px-4 py-3.5">
                  <RunStatusBadge status={run.status} />
                </td>
                <td className="px-4 py-3.5 text-xs text-ink-muted">
                  <span className="block">{run.provider}</span>
                  {run.mode && (
                    <span
                      className={`mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] ${
                        run.mode === "real"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-ink-muted"
                      }`}
                    >
                      {run.mode === "real" ? "真实" : "模拟"}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3.5 text-xs tabular-nums text-ink-muted">
                  {(run.latencyMs / 1000).toFixed(1)}s
                </td>
                <td className="px-4 py-3.5 text-xs tabular-nums text-ink-muted">
                  第 {run.attempt} 次
                </td>
                <td className="px-4 py-3.5 text-xs text-ink-muted">
                  {run.createdAt}
                </td>
                <td className="px-5 py-3.5">
                  {run.status === "失败" ? (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="block font-mono text-[10px] text-rose-600">
                          {run.errorCode}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-relaxed text-rose-700/80">
                          {run.errorMessage}
                        </span>
                        {run.retryable === false && (
                          <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-ink-muted">
                            不可重试 · 需改条件
                          </span>
                        )}
                      </div>
                      {run.retryable !== false &&
                        (recoveredTaskIds.has(run.taskId) ? (
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            任务已恢复
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRetry(run)}
                            disabled={retryingId !== null}
                            className="shrink-0 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] text-ink-soft transition hover:border-brand-300 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {retryingId === run.id ? "重试中…" : "重试"}
                          </button>
                        ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-ink-muted">无需处理</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
