import type { BudgetSlice } from "@/lib/types";

const barColors = [
  "bg-brand-500",
  "bg-violet-500",
  "bg-sky-500",
  "bg-teal-500",
  "bg-slate-400",
];

export function BudgetBreakdown({
  total,
  slices,
  compact = false,
}: {
  total: number;
  slices: BudgetSlice[];
  compact?: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs text-ink-muted">总预算</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-ink">
            ¥{total.toLocaleString()}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-ink-muted">
          已拆分 {slices.length} 类
        </span>
      </div>

      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        {slices.map((slice, index) => (
          <div
            key={slice.label}
            className={`${barColors[index % barColors.length]} h-full`}
            style={{ width: `${(slice.amount / total) * 100}%` }}
            title={`${slice.label} ¥${slice.amount.toLocaleString()}`}
          />
        ))}
      </div>

      <ul className={compact ? "space-y-2" : "space-y-3"}>
        {slices.map((slice, index) => (
          <li key={slice.label} className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                  barColors[index % barColors.length]
                }`}
              />
              <div className="min-w-0">
                <p className="text-sm text-ink">{slice.label}</p>
                {!compact && (
                  <p className="truncate text-xs text-ink-muted">{slice.hint}</p>
                )}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-medium text-ink">
                ¥{slice.amount.toLocaleString()}
              </p>
              <p className="text-[11px] text-ink-muted">
                {Math.round((slice.amount / total) * 100)}%
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
