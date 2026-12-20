import { statusLabels, type TripStatus } from "@/lib/types";

const tripStyles: Record<TripStatus, string> = {
  draft: "bg-slate-100 text-slate-600 ring-slate-200",
  saved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  exported: "bg-brand-50 text-brand-700 ring-brand-200",
};

const dotStyles: Record<TripStatus, string> = {
  draft: "bg-slate-400",
  saved: "bg-emerald-500",
  exported: "bg-brand-500",
};

export function TripStatusBadge({ status }: { status: TripStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${tripStyles[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyles[status]}`} />
      {statusLabels[status]}
    </span>
  );
}

const runStyles: Record<string, string> = {
  成功: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  失败: "bg-rose-50 text-rose-700 ring-rose-200",
  生成中: "bg-amber-50 text-amber-700 ring-amber-200",
};

const runDots: Record<string, string> = {
  成功: "bg-emerald-500",
  失败: "bg-rose-500",
  生成中: "bg-amber-500",
};

export function RunStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
        runStyles[status] ?? runStyles["生成中"]
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          runDots[status] ?? runDots["生成中"]
        } ${status === "生成中" ? "animate-pulse" : ""}`}
      />
      {status}
    </span>
  );
}
