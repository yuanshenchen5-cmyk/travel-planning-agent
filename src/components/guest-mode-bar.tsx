"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { GuestEntryButton } from "@/components/guest-entry";

/**
 * 规划页顶部的游客状态提示：
 * - 游客身份：明确标识 + 注册引导
 * - 未登录：提供免注册入口
 * - 未配置 Supabase / 匿名登录未开启：给出本地演示提示
 */
export function GuestModeBar() {
  const [ready, setReady] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [hasUser, setHasUser] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setReady(true);
      return;
    }

    setConfigured(true);

    const params = new URLSearchParams(window.location.search);
    if (params.get("guest") === "local") {
      setFallbackReason(params.get("reason") || "local");
    }

    void supabase.auth.getUser().then(({ data }) => {
      setHasUser(Boolean(data.user));
      setIsAnonymous(Boolean(data.user?.is_anonymous));
      setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setHasUser(Boolean(session?.user));
      setIsAnonymous(Boolean(session?.user?.is_anonymous));
    });

    return () => subscription.unsubscribe();
  }, []);

  if (!ready) return null;

  if (isAnonymous) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-medium text-white">
            游客模式
          </span>
          <div>
            <p className="text-xs font-medium text-sky-900">
              当前是临时游客身份，行程会保存在这个浏览器会话里
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-sky-700">
              注销、清理浏览器或更换设备后将无法找回；注册账号后，当前行程会保留，之后新建的行程也会长期保存。
            </p>
          </div>
        </div>
        <Link
          href="/login?next=/planner"
          className="shrink-0 rounded-full bg-sky-600 px-3.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-sky-700"
        >
          注册账号保留行程
        </Link>
      </div>
    );
  }

  if (hasUser) return null;

  if (!configured) {
    return (
      <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] leading-relaxed text-amber-800">
        未配置 Supabase，当前为本地演示模式：行程只保存在本机浏览器，历史页需要配置并登录后才会启用。
      </div>
    );
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
      <div>
        <p className="text-xs font-medium text-ink">
          想先看看效果？免注册直接体验
        </p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
          {fallbackReason
            ? fallbackReason === "disabled"
              ? "匿名登录尚未开启，当前为本地演示模式；开启后即可自动保存到行程库。"
              : "游客身份创建失败，当前为本地演示模式；行程只保存在本机。"
            : "自动创建一个游客身份，生成结果会保存到行程库，可随时注册保留。"}
        </p>
      </div>
      <GuestEntryButton
        className="btn-primary !px-4 !py-2 !text-xs"
        label={fallbackReason ? "重试游客模式" : "免注册直接体验"}
      />
    </div>
  );
}
