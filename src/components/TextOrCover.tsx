"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";

const KEY = "yd-murattal-view";
const EVT = "yd-murattal-view";
type View = "text" | "cover";

/** اختيار «النص» أو «الغلاف بس» للسور المرتلة: واحد لكل الجهاز، وصفحة التلاوة والمشغّل بيتغيّروا مع بعض */
export function useMurattalView(): [View, (v: View) => void] {
  const [view, setView] = useState<View>("text");
  useEffect(() => {
    const read = () => {
      try {
        setView(localStorage.getItem(KEY) === "cover" ? "cover" : "text");
      } catch {
        /* التخزين مش متاح */
      }
    };
    read();
    window.addEventListener(EVT, read);
    return () => window.removeEventListener(EVT, read);
  }, []);
  const pick = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* التخزين مش متاح */
    }
    window.dispatchEvent(new Event(EVT));
  };
  return [view, pick];
}

/** زرارين «النص مع التلاوة» و«الغلاف بس». compact للمشغّل بملء الشاشة */
export function ViewSwitch({ view, onPick, compact = false }: { view: View; onPick: (v: View) => void; compact?: boolean }) {
  const { t } = useL();
  const tabs: { v: View; label: string }[] = [
    { v: "text", label: compact ? t("النص") : t("النص مع التلاوة") },
    { v: "cover", label: t("الغلاف بس") },
  ];
  return (
    <div
      role="tablist"
      aria-label={t("طريقة العرض")}
      className={
        compact
          ? "mx-auto grid w-56 grid-cols-2 gap-1 rounded-full bg-black/25 p-1 text-[#F4EEE1]"
          : "mx-auto grid w-full max-w-sm grid-cols-2 gap-1 rounded-full border border-line bg-surface p-1"
      }
    >
      {tabs.map((x) => (
        <button
          key={x.v}
          type="button"
          role="tab"
          aria-selected={view === x.v}
          onClick={() => onPick(x.v)}
          className={`${compact ? "h-9 text-[13px]" : "h-10 text-sm"} rounded-full transition-colors ${
            view === x.v ? "bg-accent font-bold text-accent-ink" : `font-semibold ${compact ? "text-[#F4EEE1]/75" : "text-muted hover:text-text"}`
          }`}
        >
          {x.label}
        </button>
      ))}
    </div>
  );
}

/**
 * السور المرتلة في صفحة التلاوة: الزائر يختار يتابع النص مع التلاوة، أو يسيب الغلاف بس من غير نص.
 */
export function TextOrCover({ children }: { children: React.ReactNode }) {
  const [view, pick] = useMurattalView();
  return (
    <div className="flex flex-col gap-4">
      <ViewSwitch view={view} onPick={pick} />
      {view === "text" && children}
    </div>
  );
}
