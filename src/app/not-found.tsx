import Link from "next/link";

export default function NotFound() {
  return (
    <section className="container-page flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand-600">
        404
      </p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink">
        这份行程不在你的行程库里
      </h1>
      <p className="mt-2 max-w-md text-sm text-ink-muted">
        链接可能已过期，或者这份计划还没有生成完成。
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/history" className="btn-ghost">
          返回行程库
        </Link>
        <Link href="/planner" className="btn-primary">
          新建行程
        </Link>
      </div>
    </section>
  );
}
