"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ensureGuestSession } from "@/lib/supabase/guest";

export function GuestEntryButton({
  className = "btn-primary",
  label = "免注册直接体验",
  next = "/planner",
}: {
  className?: string;
  label?: string;
  next?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    if (loading) return;
    setLoading(true);

    const result = await ensureGuestSession();
    setLoading(false);

    if (result.ok) {
      router.push(next);
      router.refresh();
      return;
    }

    // 匿名入口不可用时，仍然进入规划页，由页面提示本地演示模式
    router.push(`/planner?guest=local&reason=${result.reason}`);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      className={`${className} disabled:cursor-wait disabled:opacity-70`}
    >
      {loading ? "正在进入…" : label}
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden>
        <path
          d="M4 10h11m0 0-4-4m4 4-4 4"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
