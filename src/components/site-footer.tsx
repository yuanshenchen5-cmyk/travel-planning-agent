import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200/80 bg-white">
      <div className="container-page flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand-600 to-violet-600 text-[13px] font-semibold text-white">
              旅
            </span>
            <span className="text-sm font-semibold text-ink">旅绘 AI</span>
          </div>
          <p className="text-xs text-ink-muted">
            面向自由行用户的智能行程编排平台 · 演示版本，当前使用模拟数据
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-muted">
          <Link href="/planner" className="hover:text-ink">
            规划工作台
          </Link>
          <Link href="/history" className="hover:text-ink">
            我的行程库
          </Link>
          <Link href="/admin" className="hover:text-ink">
            运营后台
          </Link>
          <span className="text-slate-300">|</span>
          <span>© 2026 旅绘 AI</span>
        </div>
      </div>
    </footer>
  );
}
