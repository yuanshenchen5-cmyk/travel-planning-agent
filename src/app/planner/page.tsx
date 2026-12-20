import type { Metadata } from "next";
import { GuestModeBar } from "@/components/guest-mode-bar";
import { SiteFooter } from "@/components/site-footer";
import { PlannerWorkspace } from "@/components/planner-workspace";
import { getTripById } from "@/lib/mock-data";

export const metadata: Metadata = {
  title: "规划工作台 · 旅绘 AI",
};

export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const { from } = await searchParams;
  const initialTrip = from ? getTripById(from) : undefined;
  const modelAvailable = Boolean(process.env.DEEPSEEK_API_KEY?.trim());

  return (
    <>
      <section className="border-b border-slate-200/70 bg-white">
        <div className="container-page py-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand-600">
                Planner
              </p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                规划工作台
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
                左侧填写旅行需求，右侧实时查看 Agent 生成的结构化行程。
                支持 DeepSeek 真实生成与本地模拟两种模式（POST
                /api/trips/plan）。
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-ink-muted">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  modelAvailable ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {modelAvailable
                ? "DeepSeek 已配置 · deepseek-chat"
                : "未配置模型 key · 可使用模拟模式"}
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-8">
        <GuestModeBar />
        <PlannerWorkspace
          initialTripId={initialTrip?.id}
          modelAvailable={modelAvailable}
        />
      </section>

      <SiteFooter />
    </>
  );
}
