import { getBrowserSupabase } from "./client";

export type GuestSessionResult =
  | { ok: true; alreadySignedIn: boolean }
  | {
      ok: false;
      reason: "unavailable" | "disabled" | "captcha" | "error";
      message: string;
    };

/**
 * 确保当前浏览器有一个会话：已有登录/游客会话时直接复用，
 * 否则尝试 Supabase 匿名登录。失败时由调用方回退本地演示模式。
 */
export async function ensureGuestSession(): Promise<GuestSessionResult> {
  const supabase = getBrowserSupabase();
  if (!supabase) {
    return {
      ok: false,
      reason: "unavailable",
      message: "未配置 Supabase，已进入本地演示模式。",
    };
  }

  const { data } = await supabase.auth.getUser();
  if (data.user) {
    return { ok: true, alreadySignedIn: true };
  }

  const { error } = await supabase.auth.signInAnonymously();

  if (!error) {
    return { ok: true, alreadySignedIn: false };
  }

  const message = (error.message || "").toLowerCase();
  const status = (error as { status?: number }).status;

  if (
    message.includes("anonymous") ||
    message.includes("disabled") ||
    status === 422
  ) {
    return {
      ok: false,
      reason: "disabled",
      message:
        "Supabase 尚未开启匿名登录，已进入本地演示模式，行程只保存在当前浏览器。",
    };
  }

  if (message.includes("captcha")) {
    return {
      ok: false,
      reason: "captcha",
      message: "匿名登录需要人机验证，当前无法自动创建游客身份，已进入本地演示模式。",
    };
  }

  return {
    ok: false,
    reason: "error",
    message: "游客身份创建失败，已进入本地演示模式，行程只保存在当前浏览器。",
  };
}
