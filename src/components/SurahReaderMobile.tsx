"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { Recording } from "@/types";
import { READING_SIZES, useReading } from "@/lib/useReading";
import { usePlayer } from "./PlayerProvider";
import { setThemeMode, themeMode, type ThemeMode } from "./ThemeToggle";
import { editionOf } from "./WirdCard";
import { PlayIcon } from "./icons";
import { useGoBack } from "./MobileBack";

/** هيدر القارئ على الموبايل: رجوع للفهرس، اسم السورة وجزءها، وزرار حجم الخط */
export function SurahReaderHeader({ surah, sub }: { surah: number; sub: string }) {
  const goBack = useGoBack();
  const { t, surahTitle } = useL();
  const [sheet, setSheet] = useState(false);
  return (
    <>
      <header className="sticky top-0 z-30 -mx-4 -mt-6 mb-2 flex items-center gap-1.5 border-b border-line bg-ink/95 px-2.5 py-2.5 backdrop-blur md:hidden">
        <button type="button" onClick={() => goBack("/quran")} aria-label={t("رجوع")} className="grid h-11 w-11 flex-none place-items-center rounded-full">
          <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="ltr:rotate-180">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
        <span className="flex min-w-0 flex-1 flex-col items-center">
          <span className="truncate text-[22px] leading-[1.2] text-gold-soft rtl:font-ruqaa ltr:text-lg ltr:font-bold">{surahTitle(surah)}</span>
          <span className="text-[11px] leading-[14px] text-muted">{sub}</span>
        </span>
        <button type="button" onClick={() => setSheet(true)} aria-label={t("حجم الخط")} aria-haspopup="dialog" className="grid h-11 w-11 flex-none place-items-center rounded-full">
          <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 7V5h10v2M9 5v14M7 19h4M14 12v-1h6v1M17 11v8M15.5 19h3" />
          </svg>
        </button>
      </header>
      <span aria-hidden className="no-tabbar hidden" />
      {sheet && <ReadingSheet onClose={() => setSheet(false)} />}
    </>
  );
}

/** إعدادات القراءة: حجم الخط والمظهر (نفس مظهر الموقع) */
function ReadingSheet({ onClose }: { onClose: () => void }) {
  const { t, toArabicDigits } = useL();
  const { size, setSize } = useReading();
  const [mode, setMode] = useState<ThemeMode>("auto");
  useEffect(() => {
    setMode(themeMode());
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const step = "grid h-11 w-11 place-items-center rounded-full border border-line disabled:opacity-30";
  return createPortal(
    <div className="fixed inset-0 z-[80] md:hidden" role="dialog" aria-modal="true" aria-label={t("إعدادات القراءة")}>
      <button type="button" aria-label={t("إغلاق")} onClick={onClose} className="absolute inset-0 bg-black/45" />
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-4 rounded-t-[26px] border-t border-line bg-surface px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2.5">
        <span aria-hidden className="mx-auto h-1 w-10 rounded-full bg-line-strong" />
        <h2 className="text-base font-bold">{t("إعدادات القراءة")}</h2>

        <div className="flex items-center gap-3">
          <span className="flex-1 text-sm font-semibold">{t("حجم الخط")}</span>
          <button type="button" onClick={() => setSize(size - 1)} disabled={size === 0} aria-label={t("تصغير الخط")} className={step}>
            <span className="text-sm">{t("أ")}</span>
          </button>
          <span className="w-8 text-center text-sm tabular-nums text-muted" aria-live="polite">
            {toArabicDigits(size + 1)}/{toArabicDigits(READING_SIZES.length)}
          </span>
          <button type="button" onClick={() => setSize(size + 1)} disabled={size === READING_SIZES.length - 1} aria-label={t("تكبير الخط")} className={step}>
            <span className="text-xl">{t("أ")}</span>
          </button>
        </div>
        <p dir="rtl" lang="ar" className="rounded-2xl border border-line bg-raised px-3 py-2 text-center font-quran" style={{ fontSize: `${READING_SIZES[size]}rem`, lineHeight: 2 }}>
          ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ
        </p>

        <div className="flex items-center gap-3">
          <span className="flex-1 text-sm font-semibold">{t("المظهر")}</span>
          <span role="radiogroup" aria-label={t("المظهر")} className="flex rounded-xl border border-line bg-ink p-[3px]">
            {(["light", "dark", "auto"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => {
                  setThemeMode(m);
                  setMode(m);
                }}
                className={`h-[30px] rounded-[9px] px-3 text-xs ${mode === m ? "bg-accent font-bold text-[#fff] dark:text-accent-ink" : "font-semibold"}`}
              >
                {m === "light" ? t("فاتح") : m === "dark" ? t("داكن") : t("تلقائي")}
              </button>
            ))}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** إطار اسم السورة فوق البسملة */
export function SurahNameFrame({ surah }: { surah: number }) {
  const { surahTitle } = useL();
  return (
    <div className="mb-[18px] mt-2.5 grid h-16 place-items-center rounded-2xl border border-line-strong bg-[linear-gradient(90deg,transparent,rgba(205,170,98,.10),transparent)] md:hidden">
      <span className="text-[28px] text-gold-soft rtl:font-ruqaa ltr:text-xl ltr:font-bold">{surahTitle(surah)}</span>
    </div>
  );
}

/** «اسمع الشيخ يقرأها»: كارت عايم فوق التابات، بيختفي لما المشغّل الصغير يظهر */
export function SurahListenCard({ surah, rec, prayers }: { surah: number; rec: Recording | null; prayers: number }) {
  const { t, toArabicDigits, formatDuration } = useL();
  const p = usePlayer();
  if (!rec || p.current) return null;
  const sub = [editionOf(rec) === "المصحف المرتل" ? t("المصحف المرتل") : rec.versionLabel, rec.durationSec ? formatDuration(rec.durationSec) : ""].filter(Boolean).join(" · ");
  return (
    <div className="fixed inset-x-3 bottom-[calc(var(--tabbar)+1.25rem)] z-40 flex items-center gap-2.5 rounded-[20px] bg-[#1E4A3C] py-2 pe-2 ps-3 text-[#F4EEE1] shadow-[0_18px_40px_-18px_rgba(0,0,0,.6)] md:hidden">
      <button
        type="button"
        onClick={() => p.playQueue([rec], 0)}
        aria-label={t("اسمع الشيخ يقرأها")}
        className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[#E7CD94] text-[#2A1E08]"
      >
        <PlayIcon className="h-4 w-4" />
      </button>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-[13px] leading-[18px]">{t("اسمع الشيخ يقرأها")}</b>
        <span className="truncate text-[11px] leading-[15px] text-[#F4EEE1]/75">{sub}</span>
      </span>
      {prayers > 0 && (
        <Link href={`/surah/${surah}`} className="flex h-9 flex-none items-center rounded-full border border-[#E7CD94]/40 px-3 text-xs font-bold text-[#E7CD94]">
          {t(prayers >= 3 && prayers <= 10 ? "في {n} صلوات" : "في {n} صلاة", { n: toArabicDigits(prayers) })}
        </Link>
      )}
    </div>
  );
}
