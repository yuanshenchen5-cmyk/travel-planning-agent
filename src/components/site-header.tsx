"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase/client";

const navItems = [
  { href: "/", label: "首页" },
  { href: "/planner", label: "规划" },
  { href: "/history", label: "行程库" },
  { href: "/admin", label: "管理后台" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [configured, setConfigured] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [isAnonymous, setIsAnonymous] = useState(false);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setConfigured(true);

    void supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? null);
      setIsAnonymous(Boolean(data.user?.is_anonymous));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user?.email ?? null);
      setIsAnonymous(Boolean(session?.user?.is_anonymous));
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleSignOut() {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center justify-between gap-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 via-violet-600 to-sky-500 text-white shadow-float">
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
          <span className="flex items-baseline gap-2">
            <span className="text-[17px] font-semibold tracking-tight text-ink">旅绘 AI</span>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-widest text-brand-600">
              Agent
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3.5 py-2 text-sm transition ${
                  active
                    ? "bg-slate-100 font-medium text-ink"
                    : "text-ink-muted hover:bg-slate-50 hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {configured ? (
            isAnonymous ? (
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-sky-600 px-2.5 py-1 text-[10px] font-medium text-white">
                  游客模式
                </span>
                <Link
                  href="/login"
                  className="hidden rounded-full px-2.5 py-1 text-[11px] text-sky-700 transition hover:bg-sky-50 sm:block"
                >
                  注册保留
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-full px-2.5 py-1 text-[11px] text-ink-muted transition hover:text-ink"
                >
                  退出
                </button>
              </div>
            ) : email ? (
              <div className="flex items-center gap-1.5">
                <span
                  className="hidden max-w-[150px] truncate rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-ink-muted sm:block"
                  title={email}
                >
                  {email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-full px-2.5 py-1 text-[11px] text-ink-muted transition hover:text-ink"
                >
                  退出
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="rounded-full px-3 py-1.5 text-xs text-ink-muted transition hover:text-ink"
              >
                登录
              </Link>
            )
          ) : (
            <span className="hidden rounded-full bg-amber-50 px-2.5 py-1 text-[10px] text-amber-700 sm:block">
              本地演示
            </span>
          )}
          <Link href="/planner" className="btn-primary !px-4 !py-2 text-[13px]">
            开始规划
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden>
              <path
                d="M4 10h11m0 0-4-4m4 4-4 4"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        </div>
      </div>
    </header>
  );
}
