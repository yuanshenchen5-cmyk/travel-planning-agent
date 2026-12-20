import { trips } from "./mock-data";
import type { Pace, Trip } from "./types";

/**
 * 规划服务层（客户端）。
 * 真实模式走 POST /api/trips/plan，由服务端调用 DeepSeek；
 * 模拟模式保留本地演示逻辑。两种模式共用状态、重试与运行日志。
 */
export const PLANNER_ENDPOINTS = {
  createPlan: "POST /api/trips/plan",
  regenerate: "POST /api/trips/:id/regenerate",
  plannerRuns: "GET /api/admin/planner-runs",
} as const;

export type PlanMode = "real" | "mock";

export type SimulatedFailure =
  | "none"
  | "timeout"
  | "rate_limit"
  | "invalid_params";

export interface PlanRequest {
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  budget: number;
  preferences: string[];
  pace: Pace;
  travelers: number;
  simulateFailure: SimulatedFailure;
}

export type PlannerErrorCode =
  | "MULTI_DESTINATION"
  | "DATE_RANGE"
  | "BUDGET_INVALID"
  | "INVALID_PARAMETERS"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_ERROR"
  | "UPSTREAM_UNAVAILABLE"
  | "RATE_LIMITED"
  | "AUTH_FAILED"
  | "MODEL_NOT_CONFIGURED"
  | "OUTPUT_INVALID"
  | "OUTPUT_TRUNCATED";

export interface PlannerFailure {
  code: PlannerErrorCode;
  message: string;
  detail?: string;
  retryable: boolean;
  status: number;
  endpoint: string;
  stage: "validation" | "upstream";
  latencyMs?: number;
}

export interface PlannerRunRecord {
  id: string;
  taskId: string;
  planId: string | null;
  destination: string;
  provider: string;
  model?: string;
  mode?: PlanMode;
  latencyMs: number;
  status: "成功" | "失败";
  errorCode?: PlannerErrorCode;
  errorMessage?: string;
  retryable?: boolean;
  attempt: number;
  createdAt: string;
  request: PlanRequest;
}

interface StoredPlan {
  trip: Trip;
  templateTripId?: string;
  source?: PlanMode;
  provider?: string;
  model?: string;
}

export interface PlanResult {
  taskId: string;
  planId: string;
  trip: Trip;
  templateTripId?: string;
  run: PlannerRunRecord;
  deduped: boolean;
  source: PlanMode;
  provider: string;
  model?: string;
}

const RUNS_KEY = "travel-agent:planner-runs";
const PLANS_KEY = "travel-agent:planned-trips";
const PROVIDER = "mock-planner-v1";
const STAGE_DELAY = 520;

export class PlannerServiceError extends Error {
  failure: PlannerFailure;
  latencyMs: number;

  constructor(failure: PlannerFailure, latencyMs: number) {
    super(failure.message);
    this.name = "PlannerServiceError";
    this.failure = failure;
    this.latencyMs = latencyMs;
  }
}

export function toPlannerFailure(error: unknown): PlannerFailure {
  if (error instanceof PlannerServiceError) {
    return { ...error.failure, latencyMs: error.latencyMs };
  }
  return {
    code: "INVALID_PARAMETERS",
    message: "服务层出现未知错误",
    detail: error instanceof Error ? error.message : String(error),
    retryable: true,
    status: 500,
    endpoint: PLANNER_ENDPOINTS.createPlan,
    stage: "upstream",
    latencyMs: 0,
  };
}

/* ------------------------------ 校验 ------------------------------ */

const SEPARATOR_PATTERN = /[、，,＋+/／]|(?<=[\u4e00-\u9fa5])和(?=[\u4e00-\u9fa5])/;

/** 拆分目的地，用于识别多目的地 */
export function splitDestinations(value: string): string[] {
  return value
    .split(SEPARATOR_PATTERN)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** 命中多目的地时返回拆分结果，否则返回 null */
export function detectMultiDestination(value: string): string[] | null {
  const parts = splitDestinations(value);
  return parts.length > 1 ? parts : null;
}

export function countTripDays(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00`).getTime();
  const end = new Date(`${endDate}T00:00:00`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return Math.round((end - start) / 86400000) + 1;
}

/**
 * 服务层校验，和规划页的即时提示使用同一份规则。
 * 真实后端上线后，这段逻辑应原样搬到 API 里，作为兜底。
 */
export function validatePlanRequest(request: PlanRequest): PlannerFailure | null {
  const destination = request.destination.trim();

  if (!destination) {
    return {
      code: "INVALID_PARAMETERS",
      message: "请填写目的地",
      detail: "目的地为空，服务层无法解析行程。",
      retryable: false,
      status: 422,
      endpoint: PLANNER_ENDPOINTS.createPlan,
      stage: "validation",
    };
  }

  const multiple = detectMultiDestination(destination);
  if (multiple) {
    return {
      code: "MULTI_DESTINATION",
      message: "目前仅支持单个目的地",
      detail: `服务层检测到 ${multiple.length} 个目的地：${multiple.join(
        " / ",
      )}。请改为单个城市后重新提交。`,
      retryable: false,
      status: 422,
      endpoint: PLANNER_ENDPOINTS.createPlan,
      stage: "validation",
    };
  }

  if (!request.origin.trim()) {
    return {
      code: "INVALID_PARAMETERS",
      message: "请填写出发地",
      detail: "缺少出发地，无法估算交通时间与预算。",
      retryable: false,
      status: 422,
      endpoint: PLANNER_ENDPOINTS.createPlan,
      stage: "validation",
    };
  }

  const days = countTripDays(request.startDate, request.endDate);
  if (days < 3 || days > 7) {
    return {
      code: "DATE_RANGE",
      message: "第一版仅支持 3 到 7 天的行程",
      detail: `当前日期范围计算为 ${days > 0 ? `${days} 天` : "无效"}，请调整出发与返程日期。`,
      retryable: false,
      status: 422,
      endpoint: PLANNER_ENDPOINTS.createPlan,
      stage: "validation",
    };
  }

  if (!Number.isFinite(request.budget) || request.budget < 1000) {
    return {
      code: "BUDGET_INVALID",
      message: "预算过低，无法生成可执行行程",
      detail: "请把总预算调整到 1000 元以上，服务层才会拆分每日预算。",
      retryable: false,
      status: 422,
      endpoint: PLANNER_ENDPOINTS.createPlan,
      stage: "validation",
    };
  }

  return null;
}

/* --------------------------- 本地存储 --------------------------- */

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 本地存储不可用时静默降级，不影响主流程
  }
}

export function listPlannerRuns(): PlannerRunRecord[] {
  return readJson<PlannerRunRecord[]>(RUNS_KEY, []).sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : -1,
  );
}

function appendRun(run: PlannerRunRecord) {
  const runs = readJson<PlannerRunRecord[]>(RUNS_KEY, []);
  writeJson(RUNS_KEY, [run, ...runs].slice(0, 100));

  // 已登录且配置 Supabase 时，额外写一份到 planner_runs；失败不影响本地记录
  if (typeof window !== "undefined") {
    void import("./supabase/db")
      .then(({ persistRunToDb }) => persistRunToDb(run))
      .catch(() => false);
  }
}

function readPlans(): Record<string, StoredPlan> {
  return readJson<Record<string, StoredPlan>>(PLANS_KEY, {});
}

function readStoredPlan(taskId: string): StoredPlan | null {
  return readPlans()[taskId] ?? null;
}

function saveStoredPlan(taskId: string, plan: StoredPlan) {
  const plans = readPlans();
  plans[taskId] = plan;
  writeJson(PLANS_KEY, plans);

  // 已登录且配置 Supabase 时同步到 trip_plans，未登录则仅保留本地
  if (typeof window !== "undefined") {
    void import("./supabase/db")
      .then(({ persistTripToDb }) => persistTripToDb(plan.trip))
      .catch(() => false);
  }
}

function latestRunForTask(taskId: string): PlannerRunRecord | undefined {
  return listPlannerRuns().find((run) => run.taskId === taskId);
}

function seedRuns() {
  if (typeof window === "undefined") return;

  const baseRequest = (overrides: Partial<PlanRequest>): PlanRequest => ({
    origin: "上海",
    destination: "札幌",
    startDate: "2026-02-10",
    endDate: "2026-02-13",
    budget: 9000,
    preferences: ["美食"],
    pace: "standard",
    travelers: 2,
    simulateFailure: "none",
    ...overrides,
  });

  const seeds: PlannerRunRecord[] = [
    {
      id: "run_seed_timeout",
      taskId: "task_seed_timeout",
      planId: null,
      destination: "札幌",
      provider: PROVIDER,
      latencyMs: 38200,
      status: "失败",
      errorCode: "UPSTREAM_TIMEOUT",
      errorMessage: "上游 POI 服务超时（第三次请求仍未返回）",
      retryable: true,
      attempt: 1,
      createdAt: "2026-12-17 10:42",
      request: baseRequest({ destination: "札幌" }),
    },
    {
      id: "run_seed_validation",
      taskId: "task_seed_validation",
      planId: null,
      destination: "成都、重庆",
      provider: PROVIDER,
      latencyMs: 180,
      status: "失败",
      errorCode: "MULTI_DESTINATION",
      errorMessage: "目前仅支持单个目的地",
      retryable: false,
      attempt: 1,
      createdAt: "2026-12-17 10:26",
      request: baseRequest({
        destination: "成都、重庆",
        startDate: "2026-05-01",
        endDate: "2026-05-04",
      }),
    },
    {
      id: "run_seed_success",
      taskId: "task_seed_success",
      planId: "task_seed_success",
      destination: "大理",
      provider: PROVIDER,
      latencyMs: 41300,
      status: "成功",
      attempt: 1,
      createdAt: "2026-12-17 09:41",
      request: baseRequest({
        destination: "大理",
        startDate: "2026-04-03",
        endDate: "2026-04-05",
        budget: 5200,
        preferences: ["自然风光", "慢生活"],
        pace: "relaxed",
      }),
    },
  ];

  // 按 id 合并演示记录，保证管理页始终有可演示的失败/成功样本，且不重复写入
  const existing = readJson<PlannerRunRecord[]>(RUNS_KEY, []);
  const existingIds = new Set(existing.map((run) => run.id));
  writeJson(
    RUNS_KEY,
    [...existing, ...seeds.filter((run) => !existingIds.has(run.id))].slice(0, 100),
  );
}

/** 确保管理页能看到几条演示运行记录（仅补齐缺失的演示数据） */
export function ensurePlannerRunsSeeded() {
  seedRuns();
  return listPlannerRuns();
}

/* --------------------------- 执行规划 --------------------------- */

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function formatNow() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate(),
  )} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function addDays(startDate: string, offset: number) {
  const date = new Date(`${startDate}T00:00:00`);
  date.setDate(date.getDate() + offset);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

export function createTaskId() {
  return `task_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function createRunId() {
  return `run_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function buildTrip(
  request: PlanRequest,
  planId: string,
  template: Trip,
): Trip {
  const dayCount = countTripDays(request.startDate, request.endDate);
  const templateDayTotal = template.days.reduce(
    (sum, day) => sum + day.dayBudget,
    0,
  );

  const days = Array.from({ length: dayCount }, (_, index) => {
    const base = template.days[index % template.days.length];
    return {
      ...base,
      id: `${planId}-d${index + 1}`,
      dayIndex: index + 1,
      date: addDays(request.startDate, index),
      dayBudget:
        templateDayTotal > 0
          ? Math.round((base.dayBudget / templateDayTotal) * request.budget)
          : Math.round(request.budget / dayCount),
      items: base.items.map((item, itemIndex) => ({
        ...item,
        id: `${planId}-d${index + 1}-i${itemIndex + 1}`,
      })),
    };
  });

  const budgetSlices = template.budgetSlices.map((slice) => ({
    ...slice,
    amount: Math.round((slice.amount / template.budget) * request.budget),
  }));

  const preferenceText = request.preferences.length
    ? `「${request.preferences.slice(0, 3).join("、")}」`
    : "经典体验";

  return {
    ...template,
    id: planId,
    title: `${request.destination.trim()} ${dayCount} 日行程`,
    origin: request.origin.trim(),
    destination: request.destination.trim(),
    startDate: request.startDate,
    endDate: request.endDate,
    travelers: request.travelers,
    budget: request.budget,
    preferences: request.preferences,
    pace: request.pace,
    status: "saved",
    createdAt: formatNow(),
    summary: `围绕${preferenceText}编排的 ${dayCount} 天行程，人均预算约 ¥${Math.round(
      request.budget / Math.max(request.travelers, 1),
    )}，动线参考「${template.destination}」示例模板。`,
    days,
    budgetSlices,
  };
}

function pickTemplate(request: PlanRequest) {
  const destination = request.destination.trim();
  return (
    trips.find((trip) => trip.destination === destination) ??
    trips.find((trip) => destination.includes(trip.destination)) ??
    trips[0]
  );
}

const SIMULATED_FAILURES: Record<
  Exclude<SimulatedFailure, "none">,
  {
    failure: PlannerFailure;
    latencyMs: number;
    failAfterStage: number;
  }
> = {
  timeout: {
    failure: {
      code: "UPSTREAM_TIMEOUT",
      message: "上游 POI 服务超时",
      detail:
        "第三次外部请求仍未返回（12000ms），本次规划已中止。可重试，重试会重新拉取 POI。",
      retryable: true,
      status: 504,
      endpoint: PLANNER_ENDPOINTS.createPlan,
      stage: "upstream",
    },
    latencyMs: 38200,
    failAfterStage: 2,
  },
  rate_limit: {
    failure: {
      code: "RATE_LIMITED",
      message: "模型服务触发限流",
      detail: "当前并发超出配额（429），稍后重试即可恢复。",
      retryable: true,
      status: 429,
      endpoint: PLANNER_ENDPOINTS.createPlan,
      stage: "upstream",
    },
    latencyMs: 12400,
    failAfterStage: 1,
  },
  invalid_params: {
    failure: {
      code: "INVALID_PARAMETERS",
      message: "请求参数不合法（模拟）",
      detail: "上游返回 400：参数校验未通过，直接重试不会成功，请修改条件。",
      retryable: false,
      status: 400,
      endpoint: PLANNER_ENDPOINTS.createPlan,
      stage: "upstream",
    },
    latencyMs: 320,
    failAfterStage: 0,
  },
};

export interface RunPlanOptions {
  taskId: string;
  attempt: number;
  request: PlanRequest;
  mode?: PlanMode;
  onStage?: (stage: number) => void;
}

/**
 * 生成 / 重试共用入口。同一个 taskId 只会产出一份计划，
 * 重试复用任务，不会新增重复行程。
 */
export async function runPlanTask({
  taskId,
  attempt,
  request,
  mode = "mock",
  onStage,
}: RunPlanOptions): Promise<PlanResult> {
  // 幂等：该任务已成功生成过计划时直接返回，不再重复创建
  const cached = readStoredPlan(taskId);
  if (cached) {
    const run = latestRunForTask(taskId);
    const source = cached.source ?? "mock";
    const provider =
      cached.provider ?? (source === "real" ? "deepseek-chat" : PROVIDER);
    return {
      taskId,
      planId: taskId,
      trip: cached.trip,
      templateTripId: cached.templateTripId,
      deduped: true,
      source,
      provider,
      model: cached.model,
      run:
        run ??
        ({
          id: createRunId(),
          taskId,
          planId: taskId,
          destination: cached.trip.destination,
          provider,
          model: cached.model,
          mode: source,
          latencyMs: 0,
          status: "成功",
          attempt,
          createdAt: formatNow(),
          request,
        } satisfies PlannerRunRecord),
    };
  }

  onStage?.(0);

  // 客户端兜底校验；真实模式下服务端还会再校验一遍
  const validationFailure = validatePlanRequest(request);
  if (validationFailure) {
    const run: PlannerRunRecord = {
      id: createRunId(),
      taskId,
      planId: null,
      destination: request.destination || "未填写",
      provider: mode === "real" ? "deepseek-chat" : PROVIDER,
      mode,
      latencyMs: 180,
      status: "失败",
      errorCode: validationFailure.code,
      errorMessage: validationFailure.message,
      retryable: validationFailure.retryable,
      attempt,
      createdAt: formatNow(),
      request,
    };
    appendRun(run);
    throw new PlannerServiceError(validationFailure, 180);
  }

  if (mode === "real") {
    return runRealPlan({ taskId, attempt, request, onStage });
  }

  const simulation =
    request.simulateFailure === "none"
      ? null
      : SIMULATED_FAILURES[request.simulateFailure];

  const totalStages = 4;
  for (let stage = 1; stage <= totalStages; stage += 1) {
    await sleep(STAGE_DELAY);
    if (
      simulation &&
      stage > simulation.failAfterStage &&
      stage === simulation.failAfterStage + 1
    ) {
      const run: PlannerRunRecord = {
        id: createRunId(),
        taskId,
        planId: null,
        destination: request.destination.trim(),
        provider: PROVIDER,
        mode: "mock",
        latencyMs: simulation.latencyMs,
        status: "失败",
        errorCode: simulation.failure.code,
        errorMessage: simulation.failure.message,
        retryable: simulation.failure.retryable,
        attempt,
        createdAt: formatNow(),
        request,
      };
      appendRun(run);
      throw new PlannerServiceError(simulation.failure, simulation.latencyMs);
    }
    onStage?.(stage);
  }

  const template = pickTemplate(request);
  const trip = buildTrip(request, taskId, template);
  const latencyMs = 38000 + Math.round(Math.random() * 7000);

  saveStoredPlan(taskId, {
    trip,
    templateTripId: template.id,
    source: "mock",
    provider: PROVIDER,
  });

  const run: PlannerRunRecord = {
    id: createRunId(),
    taskId,
    planId: taskId,
    destination: trip.destination,
    provider: PROVIDER,
    mode: "mock",
    latencyMs,
    status: "成功",
    attempt,
    createdAt: formatNow(),
    request,
  };
  appendRun(run);

  return {
    taskId,
    planId: taskId,
    trip,
    templateTripId: template.id,
    run,
    deduped: false,
    source: "mock",
    provider: PROVIDER,
  };
}

interface RealPlanResponse {
  ok: boolean;
  plan?: Trip;
  error?: PlannerFailure;
  meta?: {
    provider?: string;
    model?: string;
    latencyMs?: number;
  };
}

function failRealPlan({
  taskId,
  attempt,
  request,
  failure,
  latencyMs,
  provider,
  model,
}: {
  taskId: string;
  attempt: number;
  request: PlanRequest;
  failure: PlannerFailure;
  latencyMs: number;
  provider: string;
  model?: string;
}): never {
  const run: PlannerRunRecord = {
    id: createRunId(),
    taskId,
    planId: null,
    destination: request.destination.trim() || "未填写",
    provider,
    model,
    mode: "real",
    latencyMs,
    status: "失败",
    errorCode: failure.code,
    errorMessage: failure.message,
    retryable: failure.retryable,
    attempt,
    createdAt: formatNow(),
    request,
  };
  appendRun(run);
  throw new PlannerServiceError({ ...failure, latencyMs }, latencyMs);
}

/** 真实模式：调用服务端 /api/trips/plan（DeepSeek） */
async function runRealPlan({
  taskId,
  attempt,
  request,
  onStage,
}: {
  taskId: string;
  attempt: number;
  request: PlanRequest;
  onStage?: (stage: number) => void;
}): Promise<PlanResult> {
  onStage?.(1);
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 75000);

  let response: Response;
  try {
    response = await fetch("/api/trips/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        taskId,
        attempt,
        request: { ...request, simulateFailure: "none" },
      }),
      signal: controller.signal,
    });
  } catch {
    failRealPlan({
      taskId,
      attempt,
      request,
      latencyMs: Date.now() - startedAt,
      provider: "deepseek-chat",
      failure: {
        code: "UPSTREAM_UNAVAILABLE",
        message: "无法连接规划服务",
        detail:
          "浏览器没有收到 /api/trips/plan 的响应，请确认本地服务仍在运行后重试。",
        retryable: true,
        status: 0,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "upstream",
      },
    });
  } finally {
    clearTimeout(timer);
  }

  const payload = (await response
    .json()
    .catch(() => null)) as RealPlanResponse | null;
  const latencyMs = payload?.meta?.latencyMs ?? Date.now() - startedAt;
  const provider = payload?.meta?.provider ?? "deepseek-chat";
  const model = payload?.meta?.model;
  const plan = payload?.plan;

  if (!response.ok || !payload || payload.ok !== true || !plan) {
    const failure: PlannerFailure = payload?.error ?? {
      code: "UPSTREAM_ERROR",
      message: "规划服务返回异常",
      detail: `服务端返回 HTTP ${response.status}，未拿到可用的行程数据。`,
      retryable: response.status >= 500 || response.status === 429,
      status: response.status,
      endpoint: PLANNER_ENDPOINTS.createPlan,
      stage: "upstream",
    };
    failRealPlan({
      taskId,
      attempt,
      request,
      failure,
      latencyMs,
      provider,
      model,
    });
  }

  onStage?.(3);

  const trip = plan;
  saveStoredPlan(taskId, {
    trip,
    source: "real",
    provider,
    model,
  });

  const run: PlannerRunRecord = {
    id: createRunId(),
    taskId,
    planId: taskId,
    destination: trip.destination,
    provider,
    model,
    mode: "real",
    latencyMs,
    status: "成功",
    attempt,
    createdAt: formatNow(),
    request,
  };
  appendRun(run);

  return {
    taskId,
    planId: taskId,
    trip,
    run,
    deduped: false,
    source: "real",
    provider,
    model,
  };
}

/** 重试：复用同一个 taskId，attempt 自增，忽略上一次的模拟失败设置 */
export async function retryPlanTask(
  taskId: string,
  request: PlanRequest,
  mode: PlanMode = "mock",
  onStage?: (stage: number) => void,
): Promise<PlanResult> {
  const attempts = listPlannerRuns()
    .filter((run) => run.taskId === taskId)
    .map((run) => run.attempt);
  const attempt = attempts.length ? Math.max(...attempts) + 1 : 1;

  return runPlanTask({
    taskId,
    attempt,
    request: { ...request, simulateFailure: "none" },
    mode,
    onStage,
  });
}
