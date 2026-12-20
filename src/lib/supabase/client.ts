import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./config";

let cached: SupabaseClient | null = null;

/** 浏览器端 Supabase 客户端（使用 publishable / anon key） */
export function getBrowserSupabase(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  const env = getSupabaseEnv();
  if (!env) return null;
  if (!cached) {
    cached = createBrowserClient(env.url, env.key);
  }
  return cached;
}
