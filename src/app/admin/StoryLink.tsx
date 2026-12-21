"use client";

import { useState } from "react";
import { siteUrl } from "@/lib/site";

/**
 * زرار «لينك الستوري»: بينسخ رابط الصفحة جاهز بـ ?src=story، عشان تحطه في ستوري إنستجرام بملصق «الرابط».
 * اللي يدوس بيوصل لنفس المقطع أو التلاوة، والإحصائيات بتعدّ الزيارة على «إنستجرام (الستوري)».
 */
export function StoryLink({ path, label, className }: { path: string; label: string; className: string }) {
  const [done, setDone] = useState<"ok" | "fail" | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${siteUrl}${path}${path.includes("?") ? "&" : "?"}src=story`);
      setDone("ok");
    } catch {
      setDone("fail");
    }
    window.setTimeout(() => setDone(null), 2000);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={className}
      title={done === "ok" ? "اتنسخ ✓ حطه في الستوري بملصق «الرابط»" : "انسخ لينك للستوري (بيتحسب في الإحصائيات)"}
      aria-label={`انسخ لينك الستوري لـ ${label}`}
    >
      {done === "ok" ? (
        <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px] text-gold-soft" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      ) : (
        <svg aria-hidden viewBox="0 0 24 24" className={`h-[18px] w-[18px] ${done === "fail" ? "text-[#F0A49E]" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
        </svg>
      )}
    </button>
  );
}
