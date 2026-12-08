"use client";

import { useL } from "@/lib/i18n/client";

/** عنوان السنة وسهمين للسنة اللي قبلها واللي بعدها (السنين من الأحدث للأقدم) */
export function YearNav({ years, year, onYear, title, sub }: { years: number[]; year: number | null; onYear: (y: number) => void; title: string; sub: string }) {
  const { t } = useL();
  const i = year != null ? years.indexOf(year) : -1;
  const older = years[i + 1];
  const newer = i > 0 ? years[i - 1] : undefined;
  const btn = "flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface disabled:opacity-35";
  return (
    <div className="flex items-center justify-between">
      <button type="button" onClick={() => older != null && onYear(older)} disabled={older == null} aria-label={t("السنة اللي قبلها")} className={btn}>
        <Arrow dir="prev" />
      </button>
      <div className="flex flex-col items-center">
        <span className="whitespace-nowrap rtl:font-ruqaa text-[26px] font-bold leading-[1.25] text-gold-soft">{title}</span>
        <span className="text-xs text-muted">{sub}</span>
      </div>
      <button type="button" onClick={() => newer != null && onYear(newer)} disabled={newer == null} aria-label={t("السنة اللي بعدها")} className={btn}>
        <Arrow dir="next" />
      </button>
    </div>
  );
}

export const Arrow = ({ dir }: { dir: "prev" | "next" }) => (
  // قبل = يمين في العربي، شمال في الإنجليزي
  <svg aria-hidden viewBox="0 0 24 24" className={`h-[18px] w-[18px] ${dir === "prev" ? "ltr:rotate-180" : "rtl:rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="m9 6 6 6-6 6" />
  </svg>
);
