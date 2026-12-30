"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";

const KEY = "yd-murattal-view";

/**
 * السور المرتلة: الزائر يختار يتابع النص مع التلاوة، أو يسيب الغلاف بس من غير نص.
 * الاختيار بيتفتكر على الجهاز لكل السور.
 */
export function TextOrCover({ children }: { children: React.ReactNode }) {
  const { t } = useL();
  const [view, setView] = useState<"text" | "cover">("text");
  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === "cover") setView("cover");
    } catch {
      /* التخزين مش متاح */
    }
  }, []);
  const pick = (v: "text" | "cover") => {
    setView(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* التخزين مش متاح */
    }
  };
  const tabs: { v: "text" | "cover"; label: string }[] = [
    { v: "text", label: t("النص مع التلاوة") },
    { v: "cover", label: t("الغلاف بس") },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label={t("طريقة العرض")} className="mx-auto grid w-full max-w-sm grid-cols-2 gap-1 rounded-full border border-line bg-surface p-1">
        {tabs.map((x) => (
          <button
            key={x.v}
            type="button"
            role="tab"
            aria-selected={view === x.v}
            onClick={() => pick(x.v)}
            className={`h-10 rounded-full text-sm transition-colors ${view === x.v ? "bg-accent font-bold text-accent-ink" : "font-semibold text-muted hover:text-text"}`}
          >
            {x.label}
          </button>
        ))}
      </div>
      {view === "text" && children}
    </div>
  );
}
