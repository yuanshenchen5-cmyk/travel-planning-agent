import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { getSupabaseEnv } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "登录 · 旅绘 AI",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const configured = getSupabaseEnv() !== null;
  const safeNext = next?.startsWith("/") ? next : undefined;

  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden bg-slate-50 px-4 py-12">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-20 top-10 h-72 w-72 rounded-full bg-brand-200/40 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-sky-200/40 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="inline-flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 via-violet-600 to-sky-500 text-white shadow-float">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden>
                <path
                  d="M4 16.5c3-1.2 4.2-5.4 6-8.5 1.6-2.7 4.3-3.4 5.6-1.6 1 1.4.3 3.3-1.4 4-1.7.8-4.6.4-6.6 2.4-1 1-1.6 2.3-1.6 3.7"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <circle cx="17.5" cy="17.5" r="2" fill="currentColor" />
              </svg>
            </span>
            <span className="text-lg font-semibold tracking-tight text-ink">
              旅绘 AI
            </span>
          </Link>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink">
            登录你的旅行工作台
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            行程、运行日志与预算都会保存到你的账号下，换设备也能看到。
          </p>
        </div>

        <div className="card p-6 sm:p-8">
          <AuthForm configured={configured} next={safeNext} />
        </div>

        <p className="mt-4 text-center text-[11px] text-ink-muted">
          登录即表示你同意仅将邮箱用于账号识别。行程数据由 Supabase 存储。
        </p>
      </div>
    </div>
  );
}
