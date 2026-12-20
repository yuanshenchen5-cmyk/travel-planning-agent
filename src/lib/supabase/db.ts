import type { Trip } from "@/lib/types";
import type { PlannerRunRecord, PlanRequest } from "@/lib/planner-service";

/**
 * 浏览器端 Supabase 数据访问。
 * 未配置 Supabase 或未登录时，所有函数返回 null / false，调用方回退本地模式。
 */

async function getClient() {
  if (typeof window === "undefined") return null;
  const { getBrowserSupabase } = await import("./client");
  return getBrowserSupabase();
}

async function getUserId() {
  const supabase = await getClient();
  if (!supabase) return { supabase: null, userId: null };
  const { data } = await supabase.auth.getUser();
  return { supabase, userId: data.user?.id ?? null };
}

export async function persistTripToDb(trip: Trip): Promise<boolean> {
  const { supabase, userId } = await getUserId();
  if (!supabase || !userId) return false;

  const { error } = await supabase.from("trip_plans").upsert(
    {
      id: trip.id,
      user_id: userId,
      title: trip.title,
      origin: trip.origin,
      destination: trip.destination,
      start_date: trip.startDate,
      end_date: trip.endDate,
      travelers: trip.travelers,
      budget: trip.budget,
      preferences: trip.preferences,
      pace: trip.pace,
      status: trip.status,
      summary: trip.summary,
      cover_gradient: trip.coverGradient,
      trip,
    },
    { onConflict: "id" },
  );

  if (error) {
    console.warn("[supabase] 保存行程失败", error.message);
    return false;
  }
  return true;
}

export async function persistRunToDb(run: PlannerRunRecord): Promise<boolean> {
  const { supabase, userId } = await getUserId();
  if (!supabase || !userId) return false;

  const { error } = await supabase.from("planner_runs").upsert(
    {
      id: run.id,
      user_id: userId,
      task_id: run.taskId,
      plan_id: run.planId,
      destination: run.destination,
      provider: run.provider,
      model: run.model ?? null,
      mode: run.mode ?? null,
      latency_ms: run.latencyMs,
      status: run.status,
      error_code: run.errorCode ?? null,
      error_message: run.errorMessage ?? null,
      retryable: run.retryable ?? null,
      attempt: run.attempt,
      request: run.request,
    },
    { onConflict: "id", ignoreDuplicates: true },
  );

  if (error) {
    console.warn("[supabase] 保存运行记录失败", error.message);
    return false;
  }
  return true;
}

export async function fetchTripsFromDb(): Promise<Trip[] | null> {
  const { supabase, userId } = await getUserId();
  if (!supabase || !userId) return null;

  const { data, error } = await supabase
    .from("trip_plans")
    .select("trip")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.warn("[supabase] 读取行程失败", error.message);
    return null;
  }

  return (data ?? [])
    .map((row) => row.trip as Trip)
    .filter((trip) => Boolean(trip?.id));
}

interface RunRow {
  id: string;
  task_id: string;
  plan_id: string | null;
  destination: string;
  provider: string;
  model: string | null;
  mode: "real" | "mock" | null;
  latency_ms: number;
  status: "成功" | "失败";
  error_code: PlannerRunRecord["errorCode"] | null;
  error_message: string | null;
  retryable: boolean | null;
  attempt: number;
  request: PlanRequest;
  created_at: string;
}

function formatTimestamp(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export async function fetchRunsFromDb(): Promise<PlannerRunRecord[] | null> {
  const { supabase, userId } = await getUserId();
  if (!supabase || !userId) return null;

  const { data, error } = await supabase
    .from("planner_runs")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.warn("[supabase] 读取运行记录失败", error.message);
    return null;
  }

  return (data as RunRow[]).map((row) => ({
    id: row.id,
    taskId: row.task_id,
    planId: row.plan_id,
    destination: row.destination,
    provider: row.provider,
    model: row.model ?? undefined,
    mode: row.mode ?? undefined,
    latencyMs: row.latency_ms,
    status: row.status,
    errorCode: row.error_code ?? undefined,
    errorMessage: row.error_message ?? undefined,
    retryable: row.retryable ?? undefined,
    attempt: row.attempt,
    createdAt: formatTimestamp(row.created_at),
    request: row.request,
  }));
}
