"use client";

import { useState } from "react";

export function TripActions({ tripId }: { tripId: string }) {
  const [notice, setNotice] = useState("");

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            setNotice(`已把行程 ${tripId} 加入导出队列（占位，未接真实接口）。`)
          }
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-medium text-ink shadow-sm transition hover:bg-slate-50"
        >
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" aria-hidden>
            <path
              d="M10 3v9m0 0 3.2-3.2M10 12 6.8 8.8M4 15.5h12"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          导出
        </button>
        <button
          type="button"
          onClick={() =>
            setNotice("反馈入口为前端占位，后续接入 /api/trips/:id/feedback。")
          }
          className="inline-flex items-center gap-1.5 rounded-full border border-white/40 px-4 py-2 text-xs font-medium text-white/90 transition hover:bg-white/10"
        >
          提交反馈
        </button>
      </div>
      {notice && (
        <p className="rounded-lg bg-white/15 px-3 py-1.5 text-[11px] text-white/80">
          {notice}
        </p>
      )}
    </div>
  );
}
