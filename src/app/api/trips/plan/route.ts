import { NextResponse } from "next/server";
import {
  PLANNER_ENDPOINTS,
  validatePlanRequest,
  type PlanRequest,
  type PlannerFailure,
} from "@/lib/planner-service";
import {
  TRAVEL_PLAN_SYSTEM_PROMPT,
  buildTravelPlanUserPrompt,
} from "@/lib/prompts/travel-plan";
import { buildTripFromOutput, validatePlanOutput } from "@/lib/plan-validator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel Hobby 计划单函数上限为 60 秒

const MODEL = "deepseek-chat";
const PROVIDER = "deepseek-chat";
const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";
const REQUEST_TIMEOUT_MS = 55000;

// 基础限流：同一 IP 10 分钟内最多 10 次生成请求。
// 说明：这是单实例内存计数，Vercel 多实例/冷启动下并非全局精确限流，
// 但足以避免链接公开后被单个来源刷爆模型额度。
// 本地跑 benchmark 时可通过 RATE_LIMIT_MAX / RATE_LIMIT_WINDOW_MS 放宽，
// 线上不设置这两个变量，仍保持 10 次 / 10 分钟。
const RATE_LIMIT_WINDOW_MS =
  Number(process.env.RATE_LIMIT_WINDOW_MS) || 10 * 60 * 1000;
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX) || 10;
const rateLimitHits = new Map<string, number[]>();

function checkRateLimit(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";

  const now = Date.now();
  const recent = (rateLimitHits.get(ip) ?? []).filter(
    (timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS,
  );

  if (recent.length >= RATE_LIMIT_MAX) {
    rateLimitHits.set(ip, recent);
    const retryAfter = Math.max(
      1,
      Math.ceil((RATE_LIMIT_WINDOW_MS - (now - recent[0])) / 1000),
    );
    return { limited: true, retryAfter };
  }

  recent.push(now);
  rateLimitHits.set(ip, recent);

  // 控制内存占用，避免 Map 无限增长
  if (rateLimitHits.size > 500) {
    for (const [key, timestamps] of rateLimitHits) {
      if (timestamps.length === 0) rateLimitHits.delete(key);
    }
  }

  return { limited: false, retryAfter: 0 };
}

function respondError(failure: PlannerFailure, latencyMs: number) {
  return NextResponse.json(
    {
      ok: false,
      error: { ...failure, latencyMs },
      meta: { provider: PROVIDER, model: MODEL, latencyMs },
    },
    { status: failure.status || 500 },
  );
}

export async function GET() {
  return NextResponse.json({
    configured: Boolean(process.env.DEEPSEEK_API_KEY?.trim()),
    provider: PROVIDER,
    model: MODEL,
  });
}

export async function POST(request: Request) {
  const startedAt = Date.now();

  const rateLimit = checkRateLimit(request);
  if (rateLimit.limited) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "请求过于频繁，请稍后再试",
          detail: `同一 IP 在 ${Math.round(RATE_LIMIT_WINDOW_MS / 60000)} 分钟内最多发起 ${RATE_LIMIT_MAX} 次生成请求，请在 ${rateLimit.retryAfter} 秒后重试。`,
          retryable: true,
          status: 429,
          endpoint: PLANNER_ENDPOINTS.createPlan,
          stage: "validation",
          latencyMs: Date.now() - startedAt,
        },
        meta: { provider: PROVIDER, model: MODEL, latencyMs: Date.now() - startedAt },
      },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfter) } },
    );
  }

  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return respondError(
      {
        code: "MODEL_NOT_CONFIGURED",
        message: "未配置模型 key",
        detail:
          "服务端没有读取到 DEEPSEEK_API_KEY。请在项目根目录 .env.local 中配置后重启服务，当前可切换到模拟模式演示。",
        retryable: false,
        status: 503,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "validation",
      },
      Date.now() - startedAt,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return respondError(
      {
        code: "INVALID_PARAMETERS",
        message: "请求体不是合法 JSON",
        retryable: false,
        status: 400,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "validation",
      },
      Date.now() - startedAt,
    );
  }

  const payload = body as {
    taskId?: unknown;
    attempt?: unknown;
    request?: PlanRequest;
  };
  const planRequest = payload?.request;

  if (!planRequest) {
    return respondError(
      {
        code: "INVALID_PARAMETERS",
        message: "缺少旅行需求字段 request",
        retryable: false,
        status: 422,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "validation",
      },
      Date.now() - startedAt,
    );
  }

  const taskId =
    typeof payload.taskId === "string" && payload.taskId.trim()
      ? payload.taskId.trim()
      : `task_${Date.now().toString(36)}`;

  const validationFailure = validatePlanRequest(planRequest);
  if (validationFailure) {
    return respondError(validationFailure, Date.now() - startedAt);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let upstream: Response;
  try {
    upstream = await fetch(DEEPSEEK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: TRAVEL_PLAN_SYSTEM_PROMPT },
          { role: "user", content: buildTravelPlanUserPrompt(planRequest) },
        ],
        response_format: { type: "json_object" },
        temperature: 0.3,
        max_tokens: 8192,
        stream: false,
      }),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return respondError(
      aborted
        ? {
            code: "UPSTREAM_TIMEOUT",
            message: "模型响应超时",
            detail: `等待 DeepSeek 超过 ${REQUEST_TIMEOUT_MS / 1000} 秒，本次生成已中止。`,
            retryable: true,
            status: 504,
            endpoint: PLANNER_ENDPOINTS.createPlan,
            stage: "upstream",
          }
        : {
            code: "UPSTREAM_UNAVAILABLE",
            message: "无法连接模型服务",
            detail: "网络请求 DeepSeek 失败，请检查网络后重试。",
            retryable: true,
            status: 502,
            endpoint: PLANNER_ENDPOINTS.createPlan,
            stage: "upstream",
          },
      Date.now() - startedAt,
    );
  } finally {
    clearTimeout(timer);
  }

  if (upstream.status === 401 || upstream.status === 403) {
    return respondError(
      {
        code: "AUTH_FAILED",
        message: "模型 key 无效或已失效",
        detail:
          "DeepSeek 拒绝了鉴权，请检查服务端 DEEPSEEK_API_KEY 是否正确、是否有余额。",
        retryable: false,
        status: 401,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "upstream",
      },
      Date.now() - startedAt,
    );
  }

  if (upstream.status === 429) {
    return respondError(
      {
        code: "RATE_LIMITED",
        message: "模型服务触发限流",
        detail: "DeepSeek 返回 429，稍后重试即可恢复。",
        retryable: true,
        status: 429,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "upstream",
      },
      Date.now() - startedAt,
    );
  }

  if (!upstream.ok) {
    const retryable = upstream.status >= 500;
    const rawError = await upstream.text().catch(() => "");
    return respondError(
      {
        code: retryable ? "UPSTREAM_ERROR" : "INVALID_PARAMETERS",
        message: retryable ? "模型服务内部错误" : "模型服务拒绝了本次请求",
        detail: `DeepSeek 返回 HTTP ${upstream.status}：${rawError.slice(0, 200)}`,
        retryable,
        status: retryable ? 502 : 400,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "upstream",
      },
      Date.now() - startedAt,
    );
  }

  const completion = (await upstream.json().catch(() => null)) as {
    choices?: {
      message?: { content?: string };
      finish_reason?: string;
    }[];
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
      prompt_cache_hit_tokens?: number;
      prompt_cache_miss_tokens?: number;
    };
  } | null;

  const choice = completion?.choices?.[0];
  const content = choice?.message?.content;
  const finishReason = choice?.finish_reason;

  // 输出被 max_tokens 截断时，优先给出可读原因，避免误报成「JSON 不合法」
  if (finishReason === "length") {
    return respondError(
      {
        code: "OUTPUT_TRUNCATED",
        message: "模型输出被截断",
        detail:
          "finish_reason=length：本次输出达到 max_tokens（8192）上限，JSON 未写完。可直接重试，或减少天数/偏好后重试。",
        retryable: true,
        status: 502,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "upstream",
      },
      Date.now() - startedAt,
    );
  }

  if (typeof content !== "string" || !content.trim()) {
    return respondError(
      {
        code: "OUTPUT_INVALID",
        message: "模型没有返回可用内容",
        detail: "DeepSeek 响应中缺少 choices[0].message.content，可重试。",
        retryable: true,
        status: 502,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "upstream",
      },
      Date.now() - startedAt,
    );
  }

  // 容错：去掉代码块围栏与前后多余文字，再截取第一个 { 到最后一个 }
  let rawJson = content
    .trim()
    .replace(/```[a-zA-Z]*/g, "")
    .trim();
  const firstBrace = rawJson.indexOf("{");
  const lastBrace = rawJson.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    rawJson = rawJson.slice(firstBrace, lastBrace + 1);
  }

  let modelOutput: unknown;
  try {
    modelOutput = JSON.parse(rawJson);
  } catch {
    const tail = content.trim().slice(-80);
    return respondError(
      {
        code: "OUTPUT_INVALID",
        message: "模型输出不是合法 JSON",
        detail: `清洗代码块与多余文字后仍无法解析。内容长度 ${content.length} 字符，结尾片段：…${tail}`,
        retryable: true,
        status: 502,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "upstream",
      },
      Date.now() - startedAt,
    );
  }

  const { output, errors } = validatePlanOutput(modelOutput, planRequest);
  if (!output) {
    return respondError(
      {
        code: "OUTPUT_INVALID",
        message: "模型输出未通过校验",
        detail: errors.join("；"),
        retryable: true,
        status: 502,
        endpoint: PLANNER_ENDPOINTS.createPlan,
        stage: "upstream",
      },
      Date.now() - startedAt,
    );
  }

  const latencyMs = Date.now() - startedAt;
  const plan = buildTripFromOutput(output, planRequest, taskId);

  const usage = completion?.usage
    ? {
        promptTokens: completion.usage.prompt_tokens ?? null,
        completionTokens: completion.usage.completion_tokens ?? null,
        totalTokens: completion.usage.total_tokens ?? null,
        estimated: false,
      }
    : null;

  return NextResponse.json({
    ok: true,
    plan,
    meta: {
      provider: PROVIDER,
      model: MODEL,
      latencyMs,
      source: "real",
      usage,
    },
  });
}
