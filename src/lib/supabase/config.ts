/**
 * Supabase 环境配置。
 * 只读取 NEXT_PUBLIC_* 公开变量，不涉及 service_role / secret key。
 */
export function getSupabaseEnv(): { url: string; key: string } | null {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!rawUrl || !key) return null;

  try {
    // 兼容用户填成 https://xxx.supabase.co/rest/v1/ 的情况
    return { url: new URL(rawUrl).origin, key };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured() {
  return getSupabaseEnv() !== null;
}
