import type { BudgetSlice, ItineraryDay, Trip, TripCategory } from "@/lib/types";
import {
  addDays,
  countTripDays,
  formatNow,
  type PlanRequest,
} from "@/lib/planner-service";

export interface PlannedItem {
  startTime: string;
  endTime: string;
  placeName: string;
  category: TripCategory;
  notes: string;
  estimatedCost: number;
}

export interface PlannedDay {
  dayIndex: number;
  date: string;
  title: string;
  summary: string;
  dayBudget: number;
  items: PlannedItem[];
}

export interface PlannedOutput {
  title: string;
  summary: string;
  days: PlannedDay[];
  budgetSlices: BudgetSlice[];
  tips: string[];
}

const CATEGORIES: TripCategory[] = [
  "景点",
  "美食",
  "交通",
  "住宿",
  "体验",
  "休息",
];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const ATTRACTION_RANGE = {
  relaxed: { min: 1, max: 2 },
  standard: { min: 1, max: 4 },
  intense: { min: 1, max: 5 },
} as const;

const COVER_GRADIENTS = [
  "from-emerald-400 via-teal-500 to-cyan-600",
  "from-rose-400 via-orange-400 to-amber-500",
  "from-sky-400 via-blue-500 to-indigo-500",
  "from-amber-400 via-rose-500 to-red-600",
  "from-violet-400 via-purple-500 to-fuchsia-500",
  "from-teal-400 via-cyan-500 to-sky-600",
];

function toMinutes(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * 校验模型输出。返回 errors 非空时，调用方应按「输出不合格」处理（可重试）。
 */
export function validatePlanOutput(
  raw: unknown,
  request: PlanRequest,
): { output: PlannedOutput | null; errors: string[] } {
  const errors: string[] = [];

  if (!isRecord(raw)) {
    return { output: null, errors: ["模型返回的内容不是 JSON 对象"] };
  }

  const expectedDays = countTripDays(request.startDate, request.endDate);

  const title = asText(raw.title);
  if (!title) errors.push("缺少 title");

  const summary = asText(raw.summary);
  if (!summary) errors.push("缺少 summary");

  if (!Array.isArray(raw.days)) {
    return { output: null, errors: [...errors, "缺少 days 数组"] };
  }

  const rawDays: unknown[] = raw.days;

  if (rawDays.length !== expectedDays) {
    errors.push(
      `天数不一致：请求 ${expectedDays} 天，模型返回 ${rawDays.length} 天`,
    );
  }

  const seenPlaces = new Set<string>();
  const days: PlannedDay[] = [];

  rawDays.forEach((rawDay, index) => {
    const label = `第 ${index + 1} 天`;
    if (!isRecord(rawDay)) {
      errors.push(`${label} 不是对象`);
      return;
    }

    const expectedDate = addDays(request.startDate, index);
    const date = asText(rawDay.date);
    if (date !== expectedDate) {
      errors.push(`${label} 日期应为 ${expectedDate}，实际为 ${date || "空"}`);
    }

    if (rawDay.dayIndex !== index + 1) {
      errors.push(`${label} dayIndex 应为 ${index + 1}`);
    }

    const dayTitle = asText(rawDay.title);
    if (!dayTitle) errors.push(`${label} 缺少 title`);

    const daySummary = asText(rawDay.summary);
    if (!daySummary) errors.push(`${label} 缺少 summary`);

    const dayBudget = asNumber(rawDay.dayBudget);
    if (dayBudget === null || dayBudget < 0) {
      errors.push(`${label} dayBudget 必须是非负数字`);
    }

    if (!Array.isArray(rawDay.items) || rawDay.items.length < 2) {
      errors.push(`${label} 至少需要 2 个行程项`);
      return;
    }

    const items: PlannedItem[] = [];
    let previousEnd: number | null = null;
    let attractions = 0;

    rawDay.items.forEach((rawItem, itemIndex) => {
      const itemLabel = `${label}第 ${itemIndex + 1} 项`;
      if (!isRecord(rawItem)) {
        errors.push(`${itemLabel} 不是对象`);
        return;
      }

      const startTime = asText(rawItem.startTime);
      const endTime = asText(rawItem.endTime);
      if (!TIME_PATTERN.test(startTime) || !TIME_PATTERN.test(endTime)) {
        errors.push(`${itemLabel} 时间格式应为 HH:mm`);
      } else {
        const start = toMinutes(startTime);
        const end = toMinutes(endTime);
        if (end <= start) {
          errors.push(`${itemLabel} 结束时间必须晚于开始时间`);
        }
        if (previousEnd !== null && start < previousEnd) {
          errors.push(`${itemLabel} 与上一项时间重叠`);
        }
        previousEnd = end;
      }

      const placeName = asText(rawItem.placeName);
      if (placeName.length < 2) errors.push(`${itemLabel} placeName 无效`);

      const category = rawItem.category as TripCategory;
      if (!CATEGORIES.includes(category)) {
        errors.push(`${itemLabel} category 不在允许范围`);
      } else if (category === "景点") {
        attractions += 1;
      }

      const notes = asText(rawItem.notes);
      if (notes.length < 4) {
        errors.push(`${itemLabel} notes 过短，疑似空话`);
      }

      const estimatedCost = asNumber(rawItem.estimatedCost);
      if (estimatedCost === null || estimatedCost < 0) {
        errors.push(`${itemLabel} estimatedCost 必须是非负数字`);
      }

      if (placeName && category === "景点") {
        const key = placeName.toLowerCase();
        if (seenPlaces.has(key)) {
          errors.push(`景点重复出现：${placeName}`);
        }
        seenPlaces.add(key);
      }

      if (placeName) {
        items.push({
          startTime,
          endTime,
          placeName,
          category: CATEGORIES.includes(category) ? category : "体验",
          notes,
          estimatedCost: estimatedCost ?? 0,
        });
      }
    });

    const range = ATTRACTION_RANGE[request.pace] ?? ATTRACTION_RANGE.standard;
    if (attractions > range.max) {
      errors.push(
        `${label} 景点过多：${attractions} 个，${request.pace} 节奏上限 ${range.max} 个`,
      );
    }
    const isEdgeDay = index === 0 || index === rawDays.length - 1;
    if (!isEdgeDay && attractions < range.min) {
      errors.push(
        `${label} 景点过少：${attractions} 个，${request.pace} 节奏建议至少 ${range.min} 个`,
      );
    }
    days.push({
      dayIndex: index + 1,
      date: expectedDate,
      title: dayTitle || `第 ${index + 1} 天`,
      summary: daySummary,
      dayBudget: dayBudget ?? 0,
      items,
    });
  });

  const dayBudgetSum = days.reduce((sum, day) => sum + day.dayBudget, 0);
  if (Math.abs(dayBudgetSum - request.budget) > request.budget * 0.1) {
    errors.push(
      `每日预算之和 ${dayBudgetSum} 与总预算 ${request.budget} 误差超过 ±10%`,
    );
  }

  if (!Array.isArray(raw.budgetSlices) || raw.budgetSlices.length < 3) {
    errors.push("budgetSlices 至少需要 3 类");
  }

  const budgetSlices: BudgetSlice[] = [];
  if (Array.isArray(raw.budgetSlices)) {
    raw.budgetSlices.forEach((rawSlice, index) => {
      if (!isRecord(rawSlice)) {
        errors.push(`budgetSlices 第 ${index + 1} 项不是对象`);
        return;
      }
      const label = asText(rawSlice.label);
      const amount = asNumber(rawSlice.amount);
      const hint = asText(rawSlice.hint);
      if (!label) errors.push(`budgetSlices 第 ${index + 1} 项缺少 label`);
      if (amount === null || amount < 0) {
        errors.push(`budgetSlices 第 ${index + 1} 项 amount 无效`);
      }
      budgetSlices.push({
        label: label || `分类 ${index + 1}`,
        amount: amount ?? 0,
        hint: hint || "费用构成说明",
      });
    });
  }

  const sliceSum = budgetSlices.reduce((sum, slice) => sum + slice.amount, 0);
  if (
    budgetSlices.length > 0 &&
    Math.abs(sliceSum - request.budget) > request.budget * 0.1
  ) {
    errors.push(
      `预算拆分之和 ${sliceSum} 与总预算 ${request.budget} 误差超过 ±10%`,
    );
  }

  if (!Array.isArray(raw.tips) || raw.tips.length < 2) {
    errors.push("tips 至少需要 2 条");
  }
  const tips = Array.isArray(raw.tips)
    ? raw.tips
        .map((tip) => asText(tip))
        .filter((tip) => tip.length > 0)
        .slice(0, 6)
    : [];

  if (errors.length > 0) {
    return { output: null, errors: errors.slice(0, 8) };
  }

  return {
    output: {
      title,
      summary,
      days,
      budgetSlices,
      tips,
    },
    errors: [],
  };
}

function hashText(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 997;
  }
  return hash;
}

/** 把校验通过的模型输出组装成前端使用的 Trip */
export function buildTripFromOutput(
  output: PlannedOutput,
  request: PlanRequest,
  taskId: string,
): Trip {
  const days: ItineraryDay[] = output.days.map((day, dayIndex) => ({
    id: `${taskId}-d${dayIndex + 1}`,
    dayIndex: dayIndex + 1,
    date: day.date,
    title: day.title,
    summary: day.summary,
    dayBudget: day.dayBudget,
    items: day.items.map((item, itemIndex) => ({
      id: `${taskId}-d${dayIndex + 1}-i${itemIndex + 1}`,
      ...item,
    })),
  }));

  return {
    id: taskId,
    title: output.title,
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
    coverGradient:
      COVER_GRADIENTS[
        hashText(request.destination.trim()) % COVER_GRADIENTS.length
      ],
    summary: output.summary,
    days,
    budgetSlices: output.budgetSlices,
    tips: output.tips,
  };
}
