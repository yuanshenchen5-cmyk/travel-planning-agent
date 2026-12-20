#!/usr/bin/env node
/**
 * 真实生成评测脚本
 *
 * 用法：
 *   node scripts/benchmark.mjs
 *   node scripts/benchmark.mjs --base http://localhost:3100 --runs 9
 *
 * 前置条件：
 *   1. 本地已启动 dev server，且 .env.local 配置了 DEEPSEEK_API_KEY
 *   2. 为避免 10 次/10 分钟限流，启动 dev server 时放宽本地限流：
 *      PowerShell:  $env:RATE_LIMIT_MAX="100"; npm run dev
 *      线上不设置该变量，仍保持原有限流策略
 *
 * 输出：
 *   docs/benchmark.md
 *   docs/benchmark-results.json
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
function readArg(name, fallback) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const BASE = readArg("base", "http://localhost:3100").replace(/\/$/, "");
const OUT_DIR = readArg("out-dir", "docs");
const DELAY_MS = Number(readArg("delay", "800")) || 800;
const RUN_LIMIT = Number(readArg("runs", "0")) || 0;

const SCENARIOS = [
  {
    destination: "成都",
    origin: "上海",
    days: 3,
    budget: 4000,
    pace: "relaxed",
    preferences: ["美食", "历史文化"],
  },
  {
    destination: "西安",
    origin: "北京",
    days: 3,
    budget: 6000,
    pace: "standard",
    preferences: ["历史文化"],
  },
  {
    destination: "厦门",
    origin: "深圳",
    days: 3,
    budget: 8500,
    pace: "intense",
    preferences: ["美食", "自然风光"],
  },
  {
    destination: "大理",
    origin: "成都",
    days: 5,
    budget: 7000,
    pace: "relaxed",
    preferences: ["自然风光", "摄影"],
  },
  {
    destination: "杭州",
    origin: "上海",
    days: 5,
    budget: 10000,
    pace: "standard",
    preferences: ["历史文化", "美食"],
  },
  {
    destination: "青岛",
    origin: "北京",
    days: 5,
    budget: 13000,
    pace: "intense",
    preferences: ["自然风光", "美食"],
  },
  {
    destination: "成都",
    origin: "上海",
    days: 7,
    budget: 11000,
    pace: "standard",
    preferences: ["美食", "历史文化", "自然风光"],
  },
  {
    destination: "广州",
    origin: "深圳",
    days: 7,
    budget: 15000,
    pace: "intense",
    preferences: ["美食", "历史文化"],
  },
  {
    destination: "北京",
    origin: "上海",
    days: 7,
    budget: 20000,
    pace: "relaxed",
    preferences: ["历史文化", "摄影"],
  },
];

const scenarios = RUN_LIMIT > 0 ? SCENARIOS.slice(0, RUN_LIMIT) : SCENARIOS;

function addDays(iso, offset) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function countDays(startDate, endDate) {
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${endDate}T00:00:00Z`).getTime();
  return Math.round((end - start) / 86400000) + 1;
}

function quantile(values, ratio) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return sorted[index];
}

function mean(values) {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round(value, digits = 1) {
  return value === null || value === undefined ? null : Number(value.toFixed(digits));
}

function estimateTokens(text) {
  // 中英混排的粗略估算：约 1.6 字符 / token，仅在没有 usage 时使用
  return Math.ceil(String(text).length / 1.6);
}

function validateTrip(plan, request) {
  const expectedDays = countDays(request.startDate, request.endDate);
  const days = Array.isArray(plan?.days) ? plan.days : [];

  const daysOk = days.length === expectedDays;
  const datesOk =
    daysOk &&
    days.every((day, index) => day.date === addDays(request.startDate, index));

  const dayBudgetSum = days.reduce(
    (sum, day) => sum + (Number(day.dayBudget) || 0),
    0,
  );
  const slices = Array.isArray(plan?.budgetSlices) ? plan.budgetSlices : [];
  const sliceSum = slices.reduce(
    (sum, slice) => sum + (Number(slice.amount) || 0),
    0,
  );
  const tolerance = request.budget * 0.1;
  const budgetOk = Math.abs(dayBudgetSum - request.budget) <= tolerance;
  const slicesOk = Math.abs(sliceSum - request.budget) <= tolerance;

  const attractions = days
    .flatMap((day) => (Array.isArray(day.items) ? day.items : []))
    .filter((item) => item.category === "景点")
    .map((item) => String(item.placeName || "").trim())
    .filter(Boolean);
  const uniqueAttractions = new Set(attractions);
  const duplicateAttractions = attractions.length - uniqueAttractions.size;

  const unexpectedDestination =
    request.destination.includes("、") ||
    request.destination.includes("，") ||
    request.destination.includes(",") ||
    request.destination.includes("+") ||
    request.destination.includes("/") ||
    request.destination.includes("和");

  return {
    daysOk,
    datesOk,
    budgetOk,
    slicesOk,
    dayBudgetSum,
    sliceSum,
    duplicateAttractions,
    unexpectedDestination,
    valid:
      daysOk &&
      datesOk &&
      budgetOk &&
      slicesOk &&
      duplicateAttractions === 0 &&
      !unexpectedDestination,
  };
}

async function requestPlan(scenario, index) {
  const startDate = addDays("2026-09-01", index * 10);
  const endDate = addDays(startDate, scenario.days - 1);
  const request = {
    origin: scenario.origin,
    destination: scenario.destination,
    startDate,
    endDate,
    budget: scenario.budget,
    preferences: scenario.preferences,
    pace: scenario.pace,
    travelers: 2,
    simulateFailure: "none",
  };
  const taskId = `bench_${Date.now().toString(36)}_${index + 1}`;

  const startedAt = Date.now();
  let status = 0;
  let payload = null;
  let error = null;
  let retriedForRateLimit = false;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/api/trips/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, attempt: attempt + 1, request }),
        signal: AbortSignal.timeout(90000),
      });
      status = response.status;
      payload = await response.json().catch(() => null);

      if (response.status === 429 && attempt === 0) {
        retriedForRateLimit = true;
        const retryAfter = Number(response.headers.get("retry-after")) || 10;
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(retryAfter, 30) * 1000),
        );
        continue;
      }
      break;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
      status = 0;
      break;
    }
  }

  const latencyMs = Date.now() - startedAt;
  const ok = Boolean(payload?.ok);
  const plan = payload?.plan;
  const responseError = payload?.error ?? (error ? { code: "NETWORK_ERROR", message: error } : null);
  const checks = ok ? validateTrip(plan, request) : null;

  let usage = payload?.meta?.usage ?? null;
  let usageEstimated = false;
  if (!usage && ok) {
    usageEstimated = true;
    const promptText = `${scenario.origin}${scenario.destination}${JSON.stringify(request)}`.repeat(1);
    usage = {
      promptTokens: estimateTokens(promptText) + 1200,
      completionTokens: estimateTokens(JSON.stringify(plan)),
      totalTokens: 0,
      estimated: true,
    };
    usage.totalTokens = usage.promptTokens + usage.completionTokens;
  }

  return {
    index: index + 1,
    scenario: `${scenario.destination} ${scenario.days} 天 · ¥${scenario.budget} · ${scenario.pace}`,
    request,
    taskId,
    model: payload?.meta?.model ?? null,
    status,
    ok,
    latencyMs,
    usage,
    usageEstimated,
    retriedForRateLimit,
    checks,
    error: responseError
      ? { code: responseError.code, message: responseError.message, detail: responseError.detail ?? null }
      : null,
    plan: ok
      ? {
          title: plan.title,
          days: plan.days?.length ?? 0,
          dayBudgetSum: checks?.dayBudgetSum ?? null,
          sliceSum: checks?.sliceSum ?? null,
        }
      : null,
  };
}

function buildMarkdown(result) {
  const { summary, results, meta } = result;
  const lines = [];
  lines.push("# 真实生成评测（DeepSeek）");
  lines.push("");
  lines.push(`- 生成时间：${meta.generatedAt}`);
  lines.push(`- 调用地址：${meta.base}`);
  lines.push(`- 模型：${meta.model || "deepseek-chat"}（真实调用，非模拟）`);
  lines.push(`- 请求数：${summary.total}，成功：${summary.success}，成功率：${summary.successRate}%`);
  lines.push(
    `- 耗时：平均 ${summary.avgLatency}s，中位 ${summary.medianLatency}s，P95 ${summary.p95Latency}s（仅统计成功请求）`,
  );
  lines.push(
    `- 合规：天数/日期 ${summary.datesPass}/${summary.success}，预算 ±10% ${summary.budgetPass}/${summary.success}，预算拆分 ${summary.slicesPass}/${summary.success}，无重复景点 ${summary.duplicatePass}/${summary.success}`,
  );
  lines.push(
    `- Token：${summary.actualUsageCount} 次来自接口 usage，${summary.estimatedUsageCount} 次为字符估算`,
  );
  if (summary.errorDistribution.length) {
    lines.push(
      `- 错误码分布：${summary.errorDistribution
        .map((item) => `${item.code} × ${item.count}`)
        .join("，")}`,
    );
  }
  lines.push("");
  lines.push("| # | 场景 | 状态 | 耗时 | Prompt | Completion | Total | 天数/日期 | 预算 | 备注 |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const item of results) {
    const tokenCells = item.ok
      ? [
          item.usage?.promptTokens ?? "-",
          item.usage?.completionTokens ?? "-",
          item.usage?.totalTokens ?? "-",
        ]
      : ["-", "-", "-"];
    const notes = [];
    if (item.error) notes.push(`${item.error.code}: ${item.error.message}`);
    if (item.checks && !item.checks.datesOk) notes.push("日期不匹配");
    if (item.checks && !item.checks.budgetOk) notes.push(`每日预算和 ${item.checks.dayBudgetSum}`);
    if (item.checks && !item.checks.slicesOk) notes.push(`预算拆分和 ${item.checks.sliceSum}`);
    if (item.checks?.duplicateAttractions) notes.push(`重复景点 ${item.checks.duplicateAttractions}`);
    if (item.retriedForRateLimit) notes.push("遇 429 后等待重试");
    if (item.usageEstimated) notes.push("token 为估算");
    lines.push(
      `| ${item.index} | ${item.scenario} | ${item.ok ? "成功" : `失败 ${item.status}`} | ${(item.latencyMs / 1000).toFixed(1)}s | ${tokenCells[0]} | ${tokenCells[1]} | ${tokenCells[2]} | ${
        item.ok ? (item.checks.datesOk ? "通过" : "不通过") : "-"
      } | ${item.ok ? (item.checks.budgetOk && item.checks.slicesOk ? "通过" : "不通过") : "-"} | ${notes.join("；") || "-"} |`,
    );
  }
  lines.push("");
  lines.push("> 说明：");
  lines.push("> - 耗时包含服务端调用 DeepSeek、JSON 解析、校验与响应组装的端到端时间。");
  lines.push("> - 预算合规指每日预算之和、预算拆分之和均与请求总预算误差在 ±10% 内。");
  lines.push("> - 若请求失败，失败原因以错误码与错误信息为准，不计入成功率。");
  lines.push("> - 该结果由 `scripts/benchmark.mjs` 自动生成，请勿手工修改数字。");
  lines.push("");
  return lines.join("\n");
}

async function main() {
  console.log(`[benchmark] base=${BASE} scenarios=${scenarios.length}`);
  const results = [];

  for (let index = 0; index < scenarios.length; index += 1) {
    const scenario = scenarios[index];
    console.log(
      `[benchmark] ${index + 1}/${scenarios.length} ${scenario.destination} ${scenario.days}d ¥${scenario.budget} ${scenario.pace}`,
    );
    const result = await requestPlan(scenario, index);
    console.log(
      `[benchmark] -> ${result.ok ? "ok" : `fail(${result.error?.code ?? result.status})`} ${(result.latencyMs / 1000).toFixed(1)}s`,
    );
    results.push(result);
    if (index < scenarios.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
    }
  }

  const successResults = results.filter((item) => item.ok);
  const latencies = successResults.map((item) => item.latencyMs);
  const errorMap = new Map();
  for (const item of results.filter((entry) => !entry.ok)) {
    const code = item.error?.code ?? `HTTP_${item.status}`;
    errorMap.set(code, (errorMap.get(code) ?? 0) + 1);
  }

  const summary = {
    total: results.length,
    success: successResults.length,
    successRate: round((successResults.length / results.length) * 100, 1),
    avgLatency: round(mean(latencies) === null ? null : mean(latencies) / 1000, 2),
    medianLatency: round(quantile(latencies, 0.5) === null ? null : quantile(latencies, 0.5) / 1000, 2),
    p95Latency: round(quantile(latencies, 0.95) === null ? null : quantile(latencies, 0.95) / 1000, 2),
    datesPass: successResults.filter((item) => item.checks?.datesOk).length,
    budgetPass: successResults.filter((item) => item.checks?.budgetOk).length,
    slicesPass: successResults.filter((item) => item.checks?.slicesOk).length,
    duplicatePass: successResults.filter((item) => item.checks?.duplicateAttractions === 0).length,
    actualUsageCount: successResults.filter((item) => item.usage && !item.usageEstimated).length,
    estimatedUsageCount: successResults.filter((item) => item.usageEstimated).length,
    errorDistribution: [...errorMap.entries()]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count),
  };

  const result = {
    meta: {
      generatedAt: new Date().toISOString(),
      base: BASE,
      model: successResults[0]?.model ?? "deepseek-chat",
      scenarios: scenarios.length,
    },
    summary,
    results,
  };

  const outDir = path.resolve(process.cwd(), OUT_DIR);
  await mkdir(outDir, { recursive: true });
  const jsonPath = path.join(outDir, "benchmark-results.json");
  const markdownPath = path.join(outDir, "benchmark.md");
  await writeFile(jsonPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  await writeFile(markdownPath, buildMarkdown(result), "utf8");

  console.log(`[benchmark] wrote ${path.relative(process.cwd(), markdownPath)}`);
  console.log(`[benchmark] wrote ${path.relative(process.cwd(), jsonPath)}`);
  console.log(
    `[benchmark] success=${summary.success}/${summary.total} avg=${summary.avgLatency}s p95=${summary.p95Latency}s`,
  );
}

main().catch((error) => {
  console.error("[benchmark] failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
