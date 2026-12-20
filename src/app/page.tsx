import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { TripCard } from "@/components/trip-card";
import { trips } from "@/lib/mock-data";

const steps = [
  {
    step: "01",
    title: "描述你的旅行",
    desc: "填写出发地、目的地、日期、预算与偏好，越具体，行程越贴近你的节奏。",
  },
  {
    step: "02",
    title: "Agent 编排行程",
    desc: "解析需求 → 检索目的地 POI → 编排每日动线 → 拆分预算，全程有状态反馈。",
  },
  {
    step: "03",
    title: "调整与导出",
    desc: "在行程编辑台里按天查看、重新生成，或导出成可随时打开的旅行清单。",
  },
];

const features = [
  {
    title: "Day by Day 行程卡",
    desc: "按天呈现地点、时段、移动顺序与注意事项，不是一大段聊天文本。",
    icon: (
      <path
        d="M6 4h9l3 3v13H6zM9 9h6M9 12.5h6M9 16h4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    title: "预算自动拆分",
    desc: "交通、住宿、餐饮、门票一次拆清，每天也有独立预算参考。",
    icon: (
      <path
        d="M4 7h16v11H4zM4 11h16M8.5 15h2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    title: "我的行程库",
    desc: "历史计划像旅行库一样管理，一键重开、按原条件重新生成。",
    icon: (
      <path
        d="M5 6.5A2 2 0 0 1 7 4.5h10a2 2 0 0 1 2 2V19l-7-3.5L5 19zM9 8.5h6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    title: "任务与反馈可见",
    desc: "后台查看生成成功率、失败原因与用户反馈，问题行程可以重试。",
    icon: (
      <path
        d="M4 17V9m5 8V5m5 12v-6m5 6V8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    ),
  },
];

const stats = [
  { value: "12,480", label: "累计生成行程" },
  { value: "94.5%", label: "生成成功率" },
  { value: "42s", label: "平均生成耗时" },
];

export default function HomePage() {
  const demo = trips[0];
  const featured = trips.slice(0, 3);

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 grid-bg opacity-70 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]" />
        <div className="pointer-events-none absolute -left-40 top-10 h-80 w-80 rounded-full bg-brand-200/50 blur-3xl" />
        <div className="pointer-events-none absolute -right-32 top-32 h-96 w-96 rounded-full bg-violet-200/50 blur-3xl" />

        <div className="container-page relative pb-16 pt-14 sm:pt-20 lg:pb-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="animate-fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-200/70 bg-white/80 px-3 py-1.5 text-xs text-brand-700 shadow-sm backdrop-blur">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-500" />
                </span>
                Agent 编排 · 结构化行程 · 可保存可导出
              </span>

              <h1 className="mt-6 text-4xl font-semibold leading-[1.15] tracking-tight text-ink sm:text-5xl lg:text-[3.4rem]">
                把一句旅行想法，
                <br />
                变成<span className="gradient-text">可执行的行程</span>
              </h1>

              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-soft">
                旅绘 AI 不是聊天机器人。它把出发地、预算与偏好转换成结构化的每日路线，
                自动拆分预算、给出注意事项，并存进你的行程库。
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/planner" className="btn-primary">
                  免费生成第一份行程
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
                <Link href={`/trips/${demo.id}`} className="btn-ghost">
                  查看示例行程
                </Link>
              </div>

              <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
                {stats.map((stat) => (
                  <div key={stat.label}>
                    <dt className="sr-only">{stat.label}</dt>
                    <dd className="text-xl font-semibold tracking-tight text-ink">
                      {stat.value}
                    </dd>
                    <dd className="text-xs text-ink-muted">{stat.label}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="relative animate-fade-up [animation-delay:120ms]">
              <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-brand-100 via-white to-violet-100 opacity-80 blur-2xl" />

              <div className="relative rounded-[1.6rem] border border-white/80 bg-white/90 p-4 shadow-float backdrop-blur-xl sm:p-5">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.18em] text-ink-muted">
                      生成结果预览
                    </p>
                    <p className="mt-1 text-lg font-semibold text-ink">
                      上海 → 成都 · 4 日
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                    生成完成 · 41s
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  {demo.days.slice(0, 3).map((day) => (
                    <div
                      key={day.id}
                      className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-semibold text-brand-600 shadow-sm">
                        D{day.dayIndex}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">
                          {day.title}
                        </p>
                        <p className="truncate text-[11px] text-ink-muted">
                          {day.items
                            .slice(0, 2)
                            .map((item) => item.placeName)
                            .join(" · ")}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                        ¥{day.dayBudget.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-xl border border-slate-100 bg-white p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-muted">预算拆分</span>
                    <span className="font-medium text-ink">
                      ¥{demo.budget.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-slate-100">
                    <span className="h-full w-[48%] bg-brand-500" />
                    <span className="h-full w-[21%] bg-violet-500" />
                    <span className="h-full w-[18%] bg-sky-500" />
                    <span className="h-full w-[7%] bg-teal-500" />
                    <span className="h-full w-[6%] bg-slate-300" />
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-muted">
                    <span>交通 48%</span>
                    <span>住宿 21%</span>
                    <span>餐饮 18%</span>
                    <span>门票 7%</span>
                  </div>
                </div>
              </div>

              <div className="absolute -left-4 bottom-14 hidden animate-float rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-card sm:block">
                <p className="text-[10px] uppercase tracking-wider text-ink-muted">
                  Agent 状态
                </p>
                <p className="text-xs font-medium text-ink">已校验 28 个 POI</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200/70 bg-white">
        <div className="container-page py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand-600">
              How it works
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              从想法到行程，只需要三步
            </h2>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {steps.map((item) => (
              <div
                key={item.step}
                className="relative rounded-2xl border border-slate-200/80 bg-slate-50/50 p-6"
              >
                <span className="text-sm font-semibold text-brand-600">
                  {item.step}
                </span>
                <h3 className="mt-3 text-lg font-semibold text-ink">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand-600">
              Product
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              一个真正能用的行程工作台
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              规划页是编辑台，详情页是可执行 itinerary，历史页是你的旅行库，
              后台是运营与任务中心。
            </p>
          </div>
          <Link href="/planner" className="btn-ghost">
            进入规划工作台
          </Link>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="card p-5 transition hover:-translate-y-0.5 hover:shadow-float"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden>
                  {feature.icon}
                </svg>
              </span>
              <h3 className="mt-4 text-[15px] font-semibold text-ink">
                {feature.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {feature.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-white">
        <div className="container-page py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-brand-600">
                Demo
              </p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                看看真实生成的行程长什么样
              </h2>
            </div>
            <Link href="/history" className="btn-ghost">
              浏览全部行程
            </Link>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {featured.map((trip) => (
              <TripCard key={trip.id} trip={trip} />
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="relative overflow-hidden rounded-3xl bg-ink px-6 py-12 text-white sm:px-12">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-brand-500/40 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-violet-500/30 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                下一次旅行，从一份结构化行程开始
              </h2>
              <p className="mt-2 max-w-xl text-sm text-white/70">
                填写需求，几十秒后拿到按天编排的路线、预算拆分与出行提示。
              </p>
            </div>
            <Link
              href="/planner"
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-medium text-ink transition hover:bg-slate-100"
            >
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
      </section>

      <SiteFooter />
    </>
  );
}
