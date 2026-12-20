"use client";

import { useMemo, useState } from "react";
import { TripCard } from "@/components/trip-card";
import type { Trip, TripStatus } from "@/lib/types";

const filters: { value: TripStatus | "all"; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "draft", label: "草稿" },
  { value: "saved", label: "已保存" },
  { value: "exported", label: "已导出" },
];

export function HistoryList({ trips }: { trips: Trip[] }) {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<TripStatus | "all">("all");

  const visibleTrips = useMemo(() => {
    const key = keyword.trim();
    return trips.filter((trip) => {
      const matchStatus = status === "all" || trip.status === status;
      const matchKeyword =
        !key ||
        trip.title.includes(key) ||
        trip.destination.includes(key) ||
        trip.preferences.some((preference) => preference.includes(key));
      return matchStatus && matchKeyword;
    });
  }, [trips, keyword, status]);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <svg
            viewBox="0 0 20 20"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            fill="none"
            aria-hidden
          >
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.6" />
            <path
              d="m13.5 13.5 3 3"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索目的地、偏好或行程名称"
            className="field !pl-9"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {filters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setStatus(filter.value)}
              className={`chip !px-3 !py-1.5 !text-xs ${
                status === filter.value
                  ? "!border-brand-300 !bg-brand-50 !text-brand-700"
                  : "hover:border-slate-300"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-4 text-xs text-ink-muted">
        共 {visibleTrips.length} 份行程
        {keyword.trim() && ` · 匹配「${keyword.trim()}」`}
      </p>

      {visibleTrips.length > 0 ? (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visibleTrips.map((trip) => (
            <TripCard key={trip.id} trip={trip} />
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <p className="text-sm font-medium text-ink">没有找到匹配的行程</p>
          <p className="mt-1 text-xs text-ink-muted">
            试试换个关键词，或清除状态筛选后重新查看。
          </p>
        </div>
      )}
    </div>
  );
}
