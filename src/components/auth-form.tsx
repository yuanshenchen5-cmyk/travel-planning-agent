"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase/client";

type Mode = "login" | "register";

export function AuthForm({
  configured,
  next,
}: {
  configured: boolean;
  next?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);

  const target = next?.startsWith("/") ? next : "/history";

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data }) => {
      setIsAnonymous(Boolean(data.user?.is_anonymous));
    });
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (loading) return;

    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("未配置 Supabase，无法登录。请先在 .env.local 配置后重启服务。");
      return;
    }

    setLoading(true);
    setError("");
    setInfo("");

    try {
      if (mode === "login") {
        const { error: signInError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
        if (signInError) {
          setError(translateError(signInError.message));
          return;
        }
        router.replace(target);
        router.refresh();
        return;
      }

      if (isAnonymous) {
        const { data: updated, error: updateError } =
          await supabase.auth.updateUser({
            email: email.trim(),
            password,
          });

        if (updateError) {
          setError(translateError(updateError.message));
          return;
        }

        if (updated.user?.is_anonymous) {
          setInfo(
            "确认邮件已发送。完成邮箱确认后，游客身份会转为正式账号，当前行程会一并保留。",
          );
          return;
        }

        setIsAnonymous(false);
        router.replace(target);
        router.refresh();
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo:
            typeof window !== "undefined"
              ? `${window.location.origin}/login`
              : undefined,
        },
      });

      if (signUpError) {
        setError(translateError(signUpError.message));
        return;
      }

      if (data.session) {
        router.replace(target);
        router.refresh();
        return;
      }

      setInfo(
        "注册成功，但当前项目开启了邮箱确认。请到邮箱点击确认链接后再回来登录；如需直接登录，可在 Supabase 后台关闭 Email Confirm。",
      );
      setMode("login");
    } catch (unexpected) {
      setError(
        unexpected instanceof Error ? unexpected.message : "操作失败，请稍后重试",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="mb-6 flex rounded-full bg-slate-100 p-1">
        {(
          [
            { value: "login", label: "登录" },
            {
              value: "register",
              label: isAnonymous ? "注册保留行程" : "注册",
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setMode(tab.value);
              setError("");
              setInfo("");
            }}
            className={`flex-1 rounded-full px-4 py-2 text-sm transition ${
              mode === tab.value
                ? "bg-white font-medium text-ink shadow-sm"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {isAnonymous && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] leading-relaxed text-sky-800">
            当前是游客身份。在「注册保留行程」里填写邮箱和密码，即可把当前临时身份转为正式账号，已有行程会保留；登录其他账号则会离开游客数据。
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-xs font-medium text-ink-soft"
          >
            邮箱
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="field"
            disabled={!configured}
          />
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-xs font-medium text-ink-soft"
          >
            密码
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={6}
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="至少 6 位"
            className="field"
            disabled={!configured}
          />
        </div>

        {error && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-700">
            {error}
          </p>
        )}
        {info && (
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs leading-relaxed text-emerald-700">
            {info}
          </p>
        )}
        {!configured && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-700">
            未检测到 Supabase 配置（NEXT_PUBLIC_SUPABASE_URL /
            NEXT_PUBLIC_SUPABASE_ANON_KEY）。配置后重启服务即可登录；当前仍可使用模拟模式浏览。
          </p>
        )}

        <button
          type="submit"
          disabled={!configured || loading}
          className="btn-primary w-full justify-center !py-3 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading
            ? "处理中…"
            : mode === "login"
              ? "登录"
              : "创建账号"}
        </button>
      </form>

      <p className="mt-5 text-center text-[11px] leading-relaxed text-ink-muted">
        {mode === "login"
          ? "还没有账号？切换到「注册」，用邮箱创建即可。"
          : "注册后会自动登录；若项目开启了邮箱确认，则需先完成邮件验证。"}
      </p>
    </div>
  );
}

function translateError(message: string) {
  const text = message.toLowerCase();
  if (text.includes("invalid login credentials")) return "邮箱或密码不正确。";
  if (text.includes("email not confirmed"))
    return "邮箱尚未完成验证，请先到邮箱点击确认链接。";
  if (text.includes("user already registered")) return "该邮箱已注册，请直接登录。";
  if (text.includes("password should be at least"))
    return "密码长度不足，至少需要 6 位。";
  if (text.includes("rate limit")) return "尝试过于频繁，请稍后再试。";
  return message;
}
