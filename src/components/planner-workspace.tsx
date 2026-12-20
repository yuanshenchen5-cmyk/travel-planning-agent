"use client";

import Link from "next/link";
import { useState } from "react";
import { BudgetBreakdown } from "@/components/budget-breakdown";
import { DayTimeline } from "@/components/day-timeline";
import {
  getTripById,
  hotDestinationOptions,
  preferenceOptions,
} from "@/lib/mock-data";
import { paceLabels, type Pace } from "@/lib/types";
import {
  PLANNER_ENDPOINTS,
  countTripDays,
  createTaskId,
  detectMultiDestination,
  retryPlanTask,
  runPlanTask,
  toPlannerFailure,
  type PlanRequest,
  type PlanMode,
  type PlanResult,
  type PlannerFailure,
  type SimulatedFailure,
} from "@/lib/planner-service";

type Phase = "idle" | "running" | "success" | "failed";

const generationSteps = [
  "解析旅行需求与约束",
  "检索目的地 POI 与天气",
  "编排每日动线与用时",
  "拆分预算并生成注意事项",
];

const budgetPresets = [3000, 5000, 8800, 12000];

const paceOptions: { value: Pace; title: string; desc: string }[] = [
  { value: "relaxed", title: "轻松", desc: "每天 1-2 个重点" },
  { value: "standard", title: "均衡", desc: "经典路线 + 留白" },
  { value: "intense", title: "深度", desc: "尽量多看多走" },
];

const failureModes: { value: SimulatedFailure; label: string; hint: string }[] = [
  { value: "none", label: "不模拟，正常生成", hint: "走完整的模拟规划流程" },
  { value: "timeout", label: "上游超时", hint: "可重试 · HTTP 504" },
  { value: "rate_limit", label: "触发限流", hint: "可重试 · HTTP 429" },
  { value: "invalid_params", label: "参数错误", hint: "不可重试 · HTTP 400" },
];

const phaseMeta: Record<
  Phase,
  { label: string; pill: string; dot: string }
> = {
  idle: {
    label: "待生成",
    pill: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-400",
  },
  running: {
    label: "生成中",
    pill: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "animate-pulse bg-amber-500",
  },
  success: {
    label: "生成成功",
    pill: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
  },
  failed: {
    label: "生成失败",
    pill: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
  },
};

export function PlannerWorkspace({
  initialTripId,
  modelAvailable,
}: {
  initialTripId?: string;
  modelAvailable: boolean;
}) {
  const preset = initialTripId ? getTripById(initialTripId) : undefined;

  const [origin, setOrigin] = useState(preset?.origin ?? "上海");
  const [destination, setDestination] = useState(preset?.destination ?? "成都");
  const [startDate, setStartDate] = useState(preset?.startDate ?? "2026-05-01");
  const [endDate, setEndDate] = useState(preset?.endDate ?? "2026-05-04");
  const [travelers, setTravelers] = useState(preset?.travelers ?? 2);
  const [budget, setBudget] = useState(preset?.budget ?? 8800);
  const [preferences, setPreferences] = useState<string[]>(
    preset?.preferences ?? ["美食", "历史文化"],
  );
  const [pace, setPace] = useState<Pace>(preset?.pace ?? "standard");
  const [simulateFailure, setSimulateFailure] =
    useState<SimulatedFailure>("none");
  const [mode, setMode] = useState<PlanMode>(modelAvailable ? "real" : "mock");

  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(0);
  const [attempt, setAttempt] = useState(1);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [taskRequest, setTaskRequest] = useState<PlanRequest | null>(null);
  const [taskMode, setTaskMode] = useState<PlanMode>("mock");
  const [result, setResult] = useState<PlanResult | null>(null);
  const [failure, setFailure] = useState<PlannerFailure | null>(null);
  const [notice, setNotice] = useState("");

  const multipleDestinations = detectMultiDestination(destination);
  const dayCount = countTripDays(startDate, endDate);
  const dayRangeValid = dayCount >= 3 && dayCount <= 7;
  const progress = Math.min(
    100,
    Math.round((step / generationSteps.length) * 100),
  );

  function togglePreference(value: string) {
    setPreferences((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : [...prev, value],
    );
  }

  function buildRequest(simulated: SimulatedFailure): PlanRequest {
    return {
      origin,
      destination,
      startDate,
      endDate,
      budget,
      preferences,
      pace,
      travelers,
      simulateFailure: simulated,
    };
  }

  async function execute({
    nextAttempt,
    reuseTaskId,
    request,
    planMode,
  }: {
    nextAttempt: number;
    reuseTaskId?: string;
    request: PlanRequest;
    planMode: PlanMode;
  }) {
    if (phase === "running") return;

    const id = reuseTaskId ?? createTaskId();
    setTaskId(id);
    setTaskRequest(request);
    setTaskMode(planMode);
    setAttempt(nextAttempt);
    setStep(0);
    setPhase("running");
    setResult(null);
    setFailure(null);
    setNotice("");

    try {
      const res = reuseTaskId
        ? await retryPlanTask(id, request, planMode, setStep)
        : await runPlanTask({
            taskId: id,
            attempt: nextAttempt,
            request,
            mode: planMode,
            onStage: setStep,
          });

      setResult(res);
      setStep(generationSteps.length);
      setPhase("success");
      if (res.deduped) {
        setNotice("该任务已生成过计划，本次命中了幂等缓存，没有重复创建行程。");
      } else if (res.run.attempt > 1) {
        setNotice(
          `重试成功：复用任务 ${res.taskId}，第 ${res.run.attempt} 次尝试生成。`,
        );
      }
    } catch (error) {
      setFailure(toPlannerFailure(error));
      setPhase("failed");
    } finally {
      // 模拟失败只作用一次，重试走正常链路
      setSimulateFailure("none");
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    void execute({
      nextAttempt: 1,
      request: buildRequest(mode === "mock" ? simulateFailure : "none"),
      planMode: mode,
    });
  }

  function handleRetry() {
    if (!taskId || !failure?.retryable) return;
    void execute({
      nextAttempt: attempt + 1,
      reuseTaskId: taskId,
      request: taskRequest ?? buildRequest("none"),
      planMode: taskMode,
    });
  }

  function focusCondition() {
    const el = document.getElementById("destination");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    (el as HTMLInputElement | null)?.focus();
  }

  function linkToTemplate() {
    return `/trips/${result?.templateTripId ?? "chengdu-4d"}`;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
      <form
        onSubmit={handleSubmit}
        className="card p-5 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">旅行需求</h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-ink-muted">
            单目的地 · 3-7 天
          </span>
        </div>

        <div className="mt-4 rounded-xl bg-slate-100/80 p-1">
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              disabled={!modelAvailable || phase === "running"}
              onClick={() => setMode("real")}
              className={`rounded-lg px-2 py-1.5 text-left transition ${
                mode === "real"
                  ? "bg-white shadow-sm"
                  : "text-ink-muted hover:text-ink"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <span className="block text-xs font-medium text-ink">
                真实模型
              </span>
              <span className="block text-[10px] text-ink-muted">
                deepseek-chat
              </span>
            </button>
            <button
              type="button"
              disabled={phase === "running"}
              onClick={() => setMode("mock")}
              className={`rounded-lg px-2 py-1.5 text-left transition ${
                mode === "mock"
                  ? "bg-white shadow-sm"
                  : "text-ink-muted hover:text-ink"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <span className="block text-xs font-medium text-ink">
                模拟模式
              </span>
              <span className="block text-[10px] text-ink-muted">
                本地演示数据
              </span>
            </button>
          </div>
        </div>

        {!modelAvailable && (
          <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-700">
            未配置模型 key（DEEPSEEK_API_KEY），当前只能用模拟模式演示。
            在 .env.local 配置后重启服务即可切换真实模型。
          </p>
        )}

        {modelAvailable && mode === "real" && (
          <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] leading-relaxed text-emerald-700">
            将由 DeepSeek（deepseek-chat）实时生成，通常需要 10-40 秒。
          </p>
        )}

        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="origin" className="label">
                出发地
              </label>
              <input
                id="origin"
                value={origin}
                onChange={(event) => setOrigin(event.target.value)}
                className="field mt-1.5"
                placeholder="上海"
              />
            </div>
            <div>
              <label htmlFor="destination" className="label">
                目的地
              </label>
              <input
                id="destination"
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                className={`field mt-1.5 ${
                  multipleDestinations ? "!border-amber-400" : ""
                }`}
                placeholder="成都"
                aria-invalid={Boolean(multipleDestinations)}
              />
              {multipleDestinations && (
                <p className="mt-1 text-[11px] leading-relaxed text-amber-600">
                  目前仅支持单个目的地，检测到：
                  {multipleDestinations.join(" / ")}
                </p>
              )}
            </div>
          </div>

          <div>
            <p className="label">热门目的地</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {hotDestinationOptions.map((place) => (
                <button
                  key={place}
                  type="button"
                  onClick={() => setDestination(place)}
                  className={`chip !px-2.5 !py-1 !text-xs ${
                    destination === place
                      ? "!border-brand-300 !bg-brand-50 !text-brand-700"
                      : "hover:border-slate-300"
                  }`}
                >
                  {place}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="startDate" className="label">
                出发日期
              </label>
              <input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="field mt-1.5"
              />
            </div>
            <div>
              <label htmlFor="endDate" className="label">
                返程日期
              </label>
              <input
                id="endDate"
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="field mt-1.5"
              />
            </div>
          </div>

          <div
            className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs ${
              dayRangeValid
                ? "bg-slate-50 text-ink-muted"
                : "bg-amber-50 text-amber-700"
            }`}
          >
            <span>行程天数</span>
            <span className="font-medium">
              {dayCount > 0 ? `${dayCount} 天 ${Math.max(dayCount - 1, 0)} 晚` : "日期有误"}
              {!dayRangeValid && dayCount > 0 && " · 仅支持 3-7 天"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="travelers" className="label">
                出行人数
              </label>
              <select
                id="travelers"
                value={travelers}
                onChange={(event) => setTravelers(Number(event.target.value))}
                className="field mt-1.5"
              >
                {[1, 2, 3, 4, 5].map((count) => (
                  <option key={count} value={count}>
                    {count} 人
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="budget" className="label">
                总预算（元）
              </label>
              <input
                id="budget"
                type="number"
                min={1000}
                step={100}
                value={budget}
                onChange={(event) => setBudget(Number(event.target.value))}
                className="field mt-1.5"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {budgetPresets.map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => setBudget(amount)}
                className={`chip !px-2.5 !py-1 !text-xs ${
                  budget === amount
                    ? "!border-brand-300 !bg-brand-50 !text-brand-700"
                    : "hover:border-slate-300"
                }`}
              >
                ¥{amount.toLocaleString()}
              </button>
            ))}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <p className="label">旅行偏好</p>
              <span className="text-[11px] text-ink-muted">
                已选 {preferences.length} 项
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {preferenceOptions.map((option) => {
                const active = preferences.includes(option);
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => togglePreference(option)}
                    className={`chip !px-2.5 !py-1 !text-xs ${
                      active
                        ? "!border-brand-300 !bg-brand-50 !text-brand-700"
                        : "hover:border-slate-300"
                    }`}
                  >
                    {active && (
                      <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" aria-hidden>
                        <path
                          d="m3.5 8.5 3 3 6-7"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="label">行程节奏</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {paceOptions.map((option) => {
                const active = pace === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setPace(option.value)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition ${
                      active
                        ? "border-brand-400 bg-brand-50/70 ring-2 ring-brand-500/10"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <span
                      className={`block text-sm font-medium ${
                        active ? "text-brand-700" : "text-ink"
                      }`}
                    >
                      {option.title}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-tight text-ink-muted">
                      {option.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {mode === "mock" && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-ink">演示：模拟失败</p>
                <span className="text-[10px] text-ink-muted">仅下一次生效</span>
              </div>
              <select
                aria-label="模拟失败"
                value={simulateFailure}
                onChange={(event) =>
                  setSimulateFailure(event.target.value as SimulatedFailure)
                }
                className="field mt-2 !py-2 !text-xs"
              >
                {failureModes.map((failureOption) => (
                  <option key={failureOption.value} value={failureOption.value}>
                    {failureOption.label} · {failureOption.hint}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[10px] leading-relaxed text-ink-muted">
                失败后可以用同一个任务重试，重试不再触发模拟失败，便于验证重试链路。
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={phase === "running"}
            className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-70"
          >
            {phase === "running" ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Agent 正在编排（第 {attempt} 次尝试）…
              </>
            ) : (
              <>
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden>
                  <path
                    d="M10 2.5 11.9 8 17.5 10l-5.6 2L10 17.5 8.1 12 2.5 10 8.1 8z"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                </svg>
                生成行程
              </>
            )}
          </button>
          <p className="text-center text-[11px] leading-relaxed text-ink-muted">
            {mode === "real"
              ? `提交后调用 DeepSeek（deepseek-chat）· ${PLANNER_ENDPOINTS.createPlan}`
              : `提交会经过本地模拟服务校验 · ${PLANNER_ENDPOINTS.createPlan}`}
          </p>
        </div>
      </form>

      <section className="card min-h-[560px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-ink">结果预览</h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset ${
                phaseMeta[phase].pill
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${phaseMeta[phase].dot}`}
              />
              {phaseMeta[phase].label}
            </span>
            {phase === "failed" && failure && (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 font-mono text-[10px] text-rose-600 ring-1 ring-inset ring-rose-200">
                {failure.code}
              </span>
            )}
          </div>
          <span className="text-[11px] text-ink-muted">
            {phase === "success" && result
              ? `结构化 JSON · 已校验 ${result.trip.days.length} 天`
              : phase === "failed"
                ? "错误已记录 · 可重试或调整条件"
                : "待生成后展示每日行程与预算"}
          </span>
        </div>

        {phase === "idle" && (
          <div className="mt-6 flex min-h-[440px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-card">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" aria-hidden>
                <path
                  d="M4 16.5c3-1.2 4.2-5.4 6-8.5 1.6-2.7 4.3-3.4 5.6-1.6 1 1.4.3 3.3-1.4 4-1.7.8-4.6.4-6.6 2.4-1 1-1.6 2.3-1.6 3.7"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <circle cx="17.5" cy="17.5" r="2" fill="currentColor" />
              </svg>
            </span>
            <h3 className="mt-4 text-lg font-semibold text-ink">
              填写左侧需求，生成你的行程
            </h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
              提交后这里会展示按天编排的路线、移动顺序、每日预算与出行提示，
              失败时会显示错误原因，并支持用同一个任务重试。
            </p>
            <ul className="mt-6 grid w-full max-w-md gap-2 text-left text-xs text-ink-soft sm:grid-cols-2">
              {[
                "Day by Day 行程卡",
                "预算自动拆分",
                "失败原因与重试",
                "运行记录可追溯",
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                    <svg viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="none">
                      <path
                        d="m3.5 8.5 3 3 6-7"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {phase === "running" && (
          <div className="mt-6 space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>
                  Agent 执行进度 · 第 {attempt} 次尝试
                  {attempt > 1 && "（重试）"}
                </span>
                <span className="tabular-nums">{progress}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand-500 to-violet-500 transition-all duration-500"
                  style={{ width: `${Math.max(progress, 6)}%` }}
                />
              </div>
            </div>

            <ol className="space-y-2.5">
              {generationSteps.map((label, index) => {
                const done = index < step;
                const active = index === step;
                return (
                  <li
                    key={label}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                      active
                        ? "border-brand-200 bg-brand-50/60 text-brand-700"
                        : done
                          ? "border-slate-200 bg-white text-ink"
                          : "border-slate-100 bg-slate-50/60 text-ink-muted"
                    }`}
                  >
                    {done ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
                        <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none">
                          <path
                            d="m3.5 8.5 3 3 6-7"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    ) : active ? (
                      <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
                    ) : (
                      <span className="h-5 w-5 rounded-full border-2 border-slate-200" />
                    )}
                    {label}
                  </li>
                );
              })}
            </ol>

            <div className="space-y-3 pt-1">
              {[0, 1].map((row) => (
                <div
                  key={row}
                  className="animate-pulse rounded-2xl border border-slate-100 bg-slate-50/60 p-4"
                >
                  <div className="h-3 w-40 rounded-full bg-slate-200" />
                  <div className="mt-3 h-2.5 w-full rounded-full bg-slate-200/80" />
                  <div className="mt-2 h-2.5 w-2/3 rounded-full bg-slate-200/80" />
                </div>
              ))}
            </div>
          </div>
        )}

        {phase === "failed" && failure && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                    <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" aria-hidden>
                      <path
                        d="M10 3.5 17 16H3zM10 8v3.5M10 14h.01"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {failure.retryable ? "生成失败，可以重试" : "生成失败，需要调整条件"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {failure.stage === "validation"
                        ? `服务层校验拦截 · ${failure.endpoint}`
                        : `上游调用失败 · HTTP ${failure.status}`}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-white px-2.5 py-1 font-mono text-[10px] text-rose-600 ring-1 ring-inset ring-rose-200">
                  {failure.code}
                </span>
              </div>

              <p className="mt-4 text-sm font-medium text-ink">{failure.message}</p>
              {failure.detail && (
                <p className="mt-1 text-xs leading-relaxed text-rose-700/80">
                  {failure.detail}
                </p>
              )}

              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-white/70 p-3 text-[11px] sm:grid-cols-4">
                <div>
                  <dt className="text-ink-muted">任务 ID</dt>
                  <dd className="mt-0.5 truncate font-mono text-ink">{taskId}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">尝试次数</dt>
                  <dd className="mt-0.5 text-ink">
                    第 {attempt} 次
                    {attempt > 1 && `（重试 ${attempt - 1} 次）`}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">耗时</dt>
                  <dd className="mt-0.5 tabular-nums text-ink">
                    {failure.latencyMs
                      ? `${(failure.latencyMs / 1000).toFixed(1)}s`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">错误类型</dt>
                  <dd className="mt-0.5 text-ink">
                    {failure.retryable ? "可重试" : "不可重试"}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {failure.retryable ? (
                  <button type="button" onClick={handleRetry} className="btn-primary !px-4 !py-2 !text-xs">
                    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" aria-hidden>
                      <path
                        d="M4.5 8a6 6 0 1 1-.4 3.2M4.5 4v4h4"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    重试（第 {attempt} 次重试）
                  </button>
                ) : (
                  <span className="rounded-full bg-white px-3 py-2 text-xs text-rose-700 ring-1 ring-inset ring-rose-200">
                    该错误不可重试，请修改条件后重新生成
                  </span>
                )}
                <button type="button" onClick={focusCondition} className="btn-ghost !px-4 !py-2 !text-xs">
                  修改条件
                </button>
                {failure.code === "MODEL_NOT_CONFIGURED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("mock");
                      setPhase("idle");
                      setFailure(null);
                    }}
                    className="btn-ghost !px-4 !py-2 !text-xs"
                  >
                    切换到模拟模式
                  </button>
                )}
                {failure.retryable && (
                  <span className="text-[11px] text-ink-muted">
                    重试复用任务 {taskId}，不会产生重复计划
                  </span>
                )}
              </div>
            </div>

            <p className="rounded-xl bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-ink-muted">
              本次失败已写入{" "}
              <span className="rounded bg-white px-1.5 py-0.5 font-mono text-ink-soft">
                planner_runs
              </span>
              （浏览器本地），可在
              <Link href="/admin" className="mx-1 font-medium text-brand-600 hover:underline">
                管理后台 · 任务日志
              </Link>
              查看，并从那里再次发起重试。
            </p>
          </div>
        )}

        {phase === "success" && result && (
          <div className="mt-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${result.trip.coverGradient} text-lg font-semibold text-white`}
                >
                  {result.trip.destination.slice(0, 1)}
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {result.trip.origin} → {result.trip.destination} ·{" "}
                    {result.trip.days.length} 天{" "}
                    {result.trip.days.length - 1} 晚
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {result.trip.startDate} 至 {result.trip.endDate} ·{" "}
                    {result.trip.travelers} 人 · {paceLabels[result.trip.pace]}节奏
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-ink-muted">
                    <span className="rounded-full bg-white px-1.5 py-0.5 font-mono">
                      {result.taskId}
                    </span>
                    <span>
                      第 {result.run.attempt} 次尝试
                      {result.run.attempt > 1 && `（重试 ${result.run.attempt - 1} 次）`}
                    </span>
                    <span>· 用时 {(result.run.latencyMs / 1000).toFixed(1)}s</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-medium ring-1 ring-inset ${
                    result.source === "real"
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : "bg-slate-100 text-slate-600 ring-slate-200"
                  }`}
                >
                  {result.source === "real"
                    ? `真实生成 · ${result.model ?? "deepseek-chat"}`
                    : "模拟数据 · 本地模板"}
                </span>
                {result.source === "mock" && (
                  <Link
                    href={linkToTemplate()}
                    className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
                  >
                    查看完整行程
                  </Link>
                )}
              </div>
            </div>

            {notice && (
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {notice}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { label: "行程天数", value: `${result.trip.days.length} 天` },
                { label: "总预算", value: `¥${result.trip.budget.toLocaleString()}` },
                { label: "生成耗时", value: `${(result.run.latencyMs / 1000).toFixed(1)}s` },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5"
                >
                  <p className="text-[11px] text-ink-muted">{item.label}</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              {(result.source === "real"
                ? result.trip.days
                : result.trip.days.slice(0, 2)
              ).map((day) => (
                <DayTimeline key={day.id} day={day} compact />
              ))}
              {result.source === "mock" && result.trip.days.length > 2 && (
                <p className="rounded-xl border border-dashed border-slate-200 px-4 py-3 text-center text-xs text-ink-muted">
                  还有 {result.trip.days.length - 2} 天行程与预算明细，
                  <Link
                    href={linkToTemplate()}
                    className="ml-1 font-medium text-brand-600 hover:underline"
                  >
                    查看完整行程
                  </Link>
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-ink">预算拆分</h3>
                <span className="text-[11px] text-ink-muted">
                  按 {result.trip.travelers} 人估算
                </span>
              </div>
              <BudgetBreakdown
                total={result.trip.budget}
                slices={result.trip.budgetSlices}
                compact
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
              <p className="text-[11px] leading-relaxed text-ink-muted">
                {result.source === "real"
                  ? `由 DeepSeek（${result.model ?? "deepseek-chat"}）实时生成，已通过结构、日期、预算与景点去重校验；结果仅保存在当前浏览器。`
                  : `当前为模拟服务生成的演示数据（${PLANNER_ENDPOINTS.createPlan}），行程内容以「${result.trip.destination}」示例模板编排，未调用真实模型。`}
              </p>
              <button
                type="button"
                onClick={() =>
                  setNotice("导出接口尚未接入，此处为前端占位能力（文本 / PDF）。")
                }
                className="btn-ghost !px-4 !py-2 !text-xs"
              >
                导出行程
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
