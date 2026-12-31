"use client";

import Link from "@/lib/i18n/nav";
import { Suspense, useMemo, useState } from "react";
import { useSessionState } from "@/lib/useSessionState";
import { useSearchParams } from "next/navigation";
import { useL } from "@/lib/i18n/client";
import { newestAdded } from "@/lib/sort";
import type { LectureType, Recording } from "@/types";
import { usePlayer } from "../PlayerProvider";
import { useLongPress, useRecordingMenu } from "../RecordingMenu";
import { RecordingCover } from "../RecordingCover";
import { PauseIcon, PlayIcon } from "../icons";
import { EmptyState } from "@/components/EmptyState";

const NEW_DAYS = 14;

/**
 * الخطب والدروس، والنادرة على الموبايل: الأحدث فوق.
 * - الخطب والدروس: كبسولتين منفصلين فوق (الخطب / الدروس) زي التصميم، والنوع من الرابط.
 * - النادرة: آخر تلاوة اتضافت في كارت كبير، والباقي صفوف عادية (مفيش تصنيفات).
 */
export function ListBrowser(props: { items: Recording[]; kind: "lectures" | "rare" }) {
  if (props.kind === "rare") return <List {...props} type={null} />;
  // الخطب والدروس: النوع من الرابط (?type=khutbah أو lesson)، والكبسولات اللي فوق هي اللي بتغيّره
  return (
    <Suspense fallback={<List {...props} type="khutbah" />}>
      <WithType {...props} />
    </Suspense>
  );
}

function WithType(props: { items: Recording[]; kind: "lectures" | "rare" }) {
  const v = useSearchParams()?.get("type");
  return <List {...props} type={v === "lesson" ? "lesson" : "khutbah"} />;
}

function List({ items, kind, type }: { items: Recording[]; kind: "lectures" | "rare"; type: LectureType | null }) {
  const { t, lang, toArabicDigits, recTitle, recSubtitle, formatDuration, formatDate } = useL();
  const player = usePlayer();
  const menu = useRecordingMenu();
  const longPress = useLongPress();
  const sorted = useMemo(() => newestAdded(items), [items]);
  // الخطب: أي حاجة مش درس (القديمة اللي من غير نوع بتتحسب خطب)
  const list = useMemo(
    () => (type === "lesson" ? sorted.filter((r) => r.lectureType === "lesson") : type ? sorted.filter((r) => r.lectureType !== "lesson") : sorted),
    [sorted, type],
  );

  // الخطب: بالسنة الهجرية زي التصميم (أحدث سنة مختارة)
  const khutbahYears = useMemo(() => {
    if (type !== "khutbah") return [];
    const m = new Map<number, number>();
    for (const r of list) {
      const y = hijriYear(r.date);
      if (y) m.set(y, (m.get(y) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
  }, [list, type]);
  const [pickedYear, setPickedYear] = useSessionState<number | null>(`yd-${kind}-${type ?? ""}-year`, null);
  const activeYear = khutbahYears.some(([y]) => y === pickedYear) ? pickedYear : (khutbahYears[0]?.[0] ?? null);
  const shownList = useMemo(() => (activeYear ? list.filter((r) => hijriYear(r.date) === activeYear) : list), [list, activeYear]);

  const featured = kind === "rare" ? list[0] : undefined;
  const rows = featured ? list.slice(1) : shownList;
  const now = Date.now();
  const isNew = (r: Recording) => !!r.addedAt && now - new Date(r.addedAt).getTime() < NEW_DAYS * 864e5;

  const play = (i: number) => {
    const r = list[i];
    if (player.current?.id === r.id) player.toggle();
    else player.playQueue(list, i);
  };
  const countLabel = lang === "en" ? `${list.length} ${list.length === 1 ? "recitation" : "recitations"}` : `${toArabicDigits(list.length)} ${list.length >= 3 && list.length <= 10 ? "تلاوات" : "تلاوة"}`;

  return (
    <div className="flex flex-col gap-4">
      {khutbahYears.length > 1 && (
        <div role="group" aria-label={t("السنة")} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {khutbahYears.map(([y, n]) => {
            const on = y === activeYear;
            return (
              <button
                key={y}
                type="button"
                onClick={() => setPickedYear(y)}
                aria-pressed={on}
                className={`flex h-[54px] w-[76px] flex-none flex-col items-center justify-center gap-px rounded-2xl ${on ? "bg-accent text-[#fff] dark:text-accent-ink" : "border border-line bg-surface"}`}
              >
                <b className="text-[15px] leading-[19px]">{lang === "en" ? y : toArabicDigits(y)}</b>
                <span className="text-[10px] leading-[13px] opacity-75">{lang === "en" ? `${n} ${n === 1 ? "khutbah" : "khutbahs"}` : `${toArabicDigits(n)} ${n >= 3 && n <= 10 ? "خطب" : "خطبة"}`}</span>
              </button>
            );
          })}
        </div>
      )}
      {kind === "rare" && list.length > 0 && (
        <div className="flex items-center justify-between">
          <span className="text-[13px] text-muted">{list.length ? countLabel : ""}</span>
          <span className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold">{t("الأحدث")}</span>
        </div>
      )}

      {featured && (
        <div className="relative">
        <Link
          href={`/${featured.category}/${featured.id}`}
          {...longPress(() => menu.open(featured))}
          className="relative flex h-[190px] flex-col justify-end gap-1 overflow-hidden rounded-[26px] bg-gradient-to-br from-[#7A2B45] via-[#5A1F33] to-[#2A0E18] p-[18px] pe-[84px] text-start text-[#F4EEE1] shadow-float select-none [-webkit-touch-callout:none]"
        >
          <span aria-hidden className="pattern-stars absolute inset-0 opacity-10" />
          <span className="relative text-[11px] font-semibold text-[#E7CD94]">{t("أُضيفت حديثًا")}</span>
          <span className="relative rtl:font-ruqaa text-[32px] font-bold leading-[1.2]">{recTitle(featured)}</span>
          {recSubtitle(featured) && <span className="relative line-clamp-1 text-xs text-[#F4EEE1]/75">{recSubtitle(featured)}</span>}
        </Link>
          <button
            type="button"
            onClick={() => play(0)}
            aria-label={`${player.current?.id === featured.id && player.isPlaying ? t("إيقاف مؤقت") : t("تشغيل")} ${recTitle(featured)}`}
            className="absolute bottom-[18px] end-[18px] grid h-[52px] w-[52px] place-items-center rounded-full bg-[#E7CD94] text-[#2A0E18]"
          >
            {player.current?.id === featured.id && player.isPlaying ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
          </button>
        </div>
      )}

      {list.length === 0 && <EmptyState icon="recordings" title={t("لسه مفيش تسجيلات هنا")} body={t("أول ما تتضاف هتلاقيها هنا، ولو مفعّل الإشعارات هتوصلك على طول.")} />}

      {menu.node}
      <ul className="flex flex-col">
        {rows.map((r) => {
          const i = list.indexOf(r);
          const current = player.current?.id === r.id;
          const playing = current && player.isPlaying;
          const khutbah = type === "khutbah";
          const meta = khutbah
            ? [t("خطبة الجمعة"), formatDuration(r.durationSec)].filter(Boolean).join(" · ")
            : [kind === "lectures" && r.date ? formatDate(r.date) : recSubtitle(r), formatDuration(r.durationSec)].filter(Boolean).join(" · ");
          const hijri = khutbah ? hijriParts(r.date, lang) : null;
          return (
            <li key={r.id} className="border-b border-line last:border-0">
              <div className="flex w-full items-center gap-3 py-2.5">
              {/* الاسم والغلاف بيودّوا لصفحة التلاوة، والزرار بيشغّلها */}
              <Link href={`/${r.category}/${r.id}`} {...longPress(() => menu.open(r))} className="flex min-w-0 flex-1 items-center gap-3 text-start select-none [-webkit-touch-callout:none]">
                {hijri ? (
                  // الخطب: التاريخ هو الغلاف (اليوم بالرقعة والشهر بالدهبي)
                  <span className="relative flex h-[60px] w-[60px] flex-none flex-col items-center justify-center overflow-hidden rounded-[14px] bg-gradient-to-br from-[#1F4258] to-[#0E2130] shadow-float">
                    <span aria-hidden className="pattern-stars absolute inset-0 opacity-20" />
                    <b className="relative rtl:font-ruqaa text-[22px] leading-[1.1] text-[#F4EEE1]">{hijri.day}</b>
                    <span className="relative whitespace-nowrap text-[9px] font-semibold leading-3 text-[#E7CD94]">{hijri.month}</span>
                  </span>
                ) : (
                  <RecordingCover recording={r} className="h-14 w-14 flex-none rounded-[14px]" />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1.5">
                    <span className={`truncate text-[15px] font-bold leading-6 ${current ? "text-gold-soft" : ""}`}>{recTitle(r)}</span>
                    {isNew(r) && <span className="flex-none rounded-full bg-accent px-2 text-[10px] font-bold text-[#fff] dark:text-accent-ink">{t("جديدة")}</span>}
                  </span>
                  <span className="truncate text-xs text-muted">{meta}</span>
                </span>
              </Link>
                <button
                  type="button"
                  onClick={() => play(i)}
                  aria-label={`${playing ? t("إيقاف مؤقت") : t("تشغيل")} ${recTitle(r)}`}
                  className={`grid h-11 w-11 flex-none place-items-center rounded-full border ${current ? "border-accent bg-accent text-[#fff] dark:text-accent-ink" : "border-line-strong"}`}
                >
                  {playing ? <PauseIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** اليوم والشهر الهجري من التاريخ الميلادي (تقويم أم القرى): «٢٥» و«جمادى الآخرة» */
function hijriParts(iso: string | undefined, lang: string): { day: string; month: string } | null {
  if (!iso) return null;
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat(lang === "en" ? "en-u-ca-islamic-umalqura" : "ar-SA-u-ca-islamic-umalqura", { day: "numeric", month: "long", timeZone: "UTC" }).formatToParts(d);
    const day = parts.find((p) => p.type === "day")?.value ?? "";
    const month = parts.find((p) => p.type === "month")?.value ?? "";
    return day ? { day, month } : null;
  } catch {
    return null;
  }
}

/** السنة الهجرية من التاريخ الميلادي */
function hijriYear(iso: string | undefined): number | null {
  if (!iso) return null;
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  try {
    const y = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { year: "numeric", timeZone: "UTC" }).formatToParts(d).find((p) => p.type === "year")?.value;
    const n = y ? parseInt(y, 10) : NaN;
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}
