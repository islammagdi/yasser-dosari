"use client";

import { useBackClose } from "@/lib/useBackClose";
import Link from "@/lib/i18n/nav";
import { useEffect, useId, useMemo, useState } from "react";
import { useSessionState } from "@/lib/useSessionState";
import { useL } from "@/lib/i18n/client";
import { PRAYER_LABELS, PRAYER_LABELS_EN } from "@/lib/categories";
import { lockScroll } from "@/lib/scrollLock";
import type { Prayer, Recording } from "@/types";
import { usePlayer } from "./PlayerProvider";
import { useLongPress, useRecordingMenu } from "./RecordingMenu";
import { PauseIcon, PlayIcon, PrayerIcon } from "./icons";
import { EmptyState } from "@/components/EmptyState";

/**
 * الفروض على الموبايل (تاب التلاوات): شهر واحد في المرة.
 * - فوق: اسم الشهر والسنة (بيفتح لوحة تختار منها السنة والشهر)، وسهمين للشهر اللي قبله واللي بعده.
 * - الصلوات متقسمة «فترات إمامة»: الشيخ بيؤم نفس الصلاة أيام ورا بعض، فكل فترة كارت فيه أيامها بالترتيب،
 *   واليوم اللي مالوش تسجيل بيبان «مفيش تسجيل» عشان الترتيب ميتلخبطش.
 * الديسكتوب لسه على RecordingList.
 */
type Run = { prayer?: Prayer; items: Recording[]; days: { day: number; rec?: Recording; weekday: string }[] };

const PRAYER_ORDER: Record<Prayer, number> = { fajr: 0, maghrib: 1, isha: 2, jumuah: 3, eid: 4, istisqa: 5, kusuf: 6, khusuf: 7 };
/** أيام فاضية جوه نفس الفترة: لو الفرق بين تسجيلين أكتر من كده يبقوا فترتين */
const MAX_GAP = 3;

export function FardBrowser({ items, years, yearCounts = {} }: { items: Recording[]; years: number[]; yearCounts?: Record<number, number> }) {
  const { t, lang, toArabicDigits, hijriMonthName, formatDuration, recSubtitle } = useL();
  const player = usePlayer();
  const menu = useRecordingMenu();
  const longPress = useLongPress();
  // السنة والشهر بيتفتكروا: تفتح تلاوة وترجع تلاقي نفس الشهر
  const [year, setYear] = useSessionState<number | null>("yd-fard-year", years[0] ?? null, (v) => v != null && years.includes(v));
  const [byYear, setByYear] = useState<Record<number, Recording[]>>(() => (years[0] != null ? { [years[0]]: items } : {}));
  const [month, setMonth] = useSessionState<number | null>("yd-fard-month", null, (v) => v == null || (v >= 1 && v <= 12));
  /** لما ترجع لسنة قبلها بالسهم: افتح على آخر شهر فيها بدل أول شهر */
  const [wantEdge, setWantEdge] = useState<"last" | "first">("last");
  const [sheet, setSheet] = useState(false);
  const [open, setOpen] = useState<number>(0);

  // السنين القديمة بتتجاب لما تفتحها
  useEffect(() => {
    if (year == null || byYear[year]) return;
    let alive = true;
    fetch(`/api/years/fard/${year}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => alive && setByYear((m) => ({ ...m, [year]: d.items ?? [] })))
      .catch(() => alive && setByYear((m) => ({ ...m, [year]: [] })));
    return () => {
      alive = false;
    };
  }, [year, byYear]);

  const yearItems = useMemo(() => (year != null ? byYear[year] : undefined), [year, byYear]);
  const counts = useMemo(() => {
    const c = new Map<number, number>();
    for (const r of yearItems ?? []) if (r.hijriMonth) c.set(r.hijriMonth, (c.get(r.hijriMonth) ?? 0) + 1);
    return c;
  }, [yearItems]);
  const months = useMemo(() => [...counts.keys()].sort((a, b) => a - b), [counts]);

  // أول ما السنة تتحمّل: افتح على آخر شهر فيه تسجيلات (أو أول شهر لو جاي بالسهم من السنة اللي قبلها)
  const activeMonth = month != null && counts.has(month) ? month : months.length ? (wantEdge === "last" ? months[months.length - 1] : months[0]) : null;

  const monthItems = useMemo(() => (yearItems ?? []).filter((r) => r.hijriMonth === activeMonth), [yearItems, activeMonth]);
  const runs = useMemo(() => buildRuns(monthItems, lang), [monthItems, lang]);
  // الأحدث فوق، وأول فترة مفتوحة
  const shown = useMemo(() => [...runs].reverse(), [runs]);
  useEffect(() => setOpen(0), [year, activeMonth]);

  const yi = year != null ? years.indexOf(year) : -1;
  const mi = activeMonth != null ? months.indexOf(activeMonth) : -1;
  const canPrev = mi > 0 || yi < years.length - 1;
  const canNext = (mi >= 0 && mi < months.length - 1) || yi > 0;
  const go = (dir: -1 | 1) => {
    if (mi >= 0 && months[mi + dir] != null) return setMonth(months[mi + dir]);
    const ny = years[yi - dir];
    if (ny == null) return;
    setWantEdge(dir === -1 ? "last" : "first");
    setMonth(null);
    setYear(ny);
  };

  const prayerName = (p?: Prayer) => (p ? (lang === "en" ? PRAYER_LABELS_EN[p] : PRAYER_LABELS[p]) : t("الصلاة"));
  /**
   * عنوان الفترة: «صلاة العشاء». التسجيلات اللي من غير نوع صلاة (زي صلاة الجمعة، لأن لوحة التحكم مفيهاش «الجمعة»)
   * كانت بتطلع «صلاة الصلاة»: لو فيها الجمعة تبقى «صلاة الجمعة»، وإلا عنوان التسجيل نفسه
   */
  const runTitle = (run: Run) => {
    if (run.prayer) return lang === "en" ? `${prayerName(run.prayer)} Prayer` : `صلاة ${prayerName(run.prayer)}`;
    const text = (r: Recording) => `${r.prayerLabel ?? ""} ${r.title} ${r.searchText ?? ""}`;
    const friday = run.items.every((r) => /الجمعة|جمعة|friday|jumu/i.test(text(r)) || (r.date && new Date(`${r.date.slice(0, 10)}T12:00:00Z`).getUTCDay() === 5));
    if (friday) return lang === "en" ? "Friday Prayer" : "صلاة الجمعة";
    const label = run.items[0].prayerLabel;
    return label && lang !== "en" ? label : t("صلوات أخرى");
  };
  const total = monthItems.length;
  const yLabel = year != null ? (lang === "en" ? `${year}` : toArabicDigits(year)) : "";

  return (
    <div className="flex flex-col gap-4">
      {/* الشهر: السهمين ودوسة على الاسم بتفتح لوحة السنين والشهور */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={!canPrev}
          aria-label={t("الشهر اللي قبله")}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface disabled:opacity-35"
        >
          <Arrow dir="prev" />
        </button>
        <button type="button" onClick={() => setSheet(true)} aria-haspopup="dialog" className="flex flex-col items-center rounded-2xl px-3 py-1">
          <span className="flex items-center gap-1.5">
            <span className="whitespace-nowrap rtl:font-ruqaa text-[26px] font-bold leading-[1.25] text-gold-soft">
              {activeMonth ? `${hijriMonthName(activeMonth)} ${yLabel}` : yLabel}
            </span>
            <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 text-gold" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
          <span className="text-xs text-muted">{yearItems ? prayersCount(total, lang, toArabicDigits) : t("جارٍ التحميل…")}</span>
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={!canNext}
          aria-label={t("الشهر اللي بعده")}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface disabled:opacity-35"
        >
          <Arrow dir="next" />
        </button>
      </div>

      {yearItems && shown.length === 0 && (
        <EmptyState icon="recordings" title={t("مفيش تسجيلات في الشهر ده")} body={t("قلّب بالأسهم للشهر اللي قبله أو اللي بعده.")} />
      )}

      {shown.map((run, ri) => {
        const expanded = open === ri;
        const first = run.days[0];
        const last = run.days[run.days.length - 1];
        const range =
          run.days.length > 1
            ? `${first.weekday} ${toArabicDigits(first.day)} – ${last.weekday} ${toArabicDigits(last.day)}`
            : `${first.weekday} ${toArabicDigits(first.day)}`;
        const playRun = (i = 0) => player.playQueue(run.items, i);
        return (
          <section key={`${run.prayer}-${first.day}`} className="overflow-hidden rounded-[22px] border border-line bg-surface">
            <div className="flex items-center gap-3 bg-gradient-to-bl from-gold/10 to-transparent p-3.5">
              <button
                type="button"
                onClick={() => setOpen(expanded ? -1 : ri)}
                aria-expanded={expanded}
                className="flex min-w-0 flex-1 items-center gap-3 text-start"
              >
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[14px] bg-gradient-to-br from-[#1E4A3C] to-[#0F2A21] text-[#E7CD94]">
                  {run.prayer ? <PrayerIcon prayer={run.prayer} className="h-5 w-5" /> : null}
                </span>
                <span className="flex min-w-0 flex-col">
                  {run.days.length > 1 && <span className="text-[11px] font-semibold leading-4 text-gold">{t("أسبوع الإمامة")}</span>}
                  <span className="text-[16px] font-bold leading-6">{runTitle(run)}</span>
                  <span className="text-xs text-muted">{range}</span>
                </span>
              </button>
              {expanded ? (
                <button
                  type="button"
                  onClick={() => playRun()}
                  aria-label={t("شغّل الأسبوع كله")}
                  className="flex h-9 flex-none items-center gap-1.5 rounded-full border border-line-strong bg-raised px-3 text-xs font-semibold"
                >
                  <PlayIcon className="h-[11px] w-[11px]" />
                  {t("الكل")}
                </button>
              ) : (
                <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px] flex-none text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              )}
            </div>
            {expanded && (
              <ol className="px-3.5 pb-2 pt-1">
                {run.days.map((d, di) => {
                  const lastRow = di === run.days.length - 1;
                  const rec = d.rec;
                  const current = !!rec && player.current?.id === rec.id;
                  const playing = current && player.isPlaying;
                  const pill = (
                    <span
                      className={`relative z-[1] flex h-11 w-11 flex-none flex-col items-center justify-center rounded-[14px] ${
                        !rec ? "border border-dashed border-line-strong text-muted/70" : current ? "bg-accent text-[#fff] dark:text-accent-ink" : "border border-line bg-raised"
                      }`}
                    >
                      <span className="text-[9px] leading-[11px] opacity-80">{shortDay(d.weekday)}</span>
                      <span className="text-base font-bold leading-[19px]">{toArabicDigits(d.day)}</span>
                    </span>
                  );
                  return (
                    <li key={d.day} className="relative flex items-center gap-3 py-1.5">
                      {!lastRow && <span aria-hidden className="absolute bottom-[-8px] top-[52px] start-[21px] w-0.5 bg-line" />}
                      {pill}
                      {rec ? (
                        <>
                          {/* الاسم بيودّي لصفحة التلاوة، والزرار بيشغّلها */}
                          <Link
                            href={`/${rec.category}/${rec.id}`}
                            {...longPress(() => menu.open(rec))}
                            className="flex min-w-0 flex-1 flex-col text-start select-none [-webkit-touch-callout:none]"
                          >
                            <span className="truncate text-[14px] font-semibold leading-5">{recSubtitle(rec) || prayerName(rec.prayer)}</span>
                            <span className="text-[11px] text-muted">{formatDuration(rec.durationSec)}</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => (current ? player.toggle() : playRun(run.items.indexOf(rec)))}
                            aria-label={`${playing ? t("إيقاف مؤقت") : t("تشغيل")} ${recSubtitle(rec) || prayerName(rec.prayer)}`}
                            className={`flex h-11 w-11 flex-none items-center justify-center rounded-full border ${
                              current ? "border-accent bg-accent text-[#fff] dark:text-accent-ink" : "border-line-strong"
                            }`}
                          >
                            {playing ? <PauseIcon className="h-[13px] w-[13px]" /> : <PlayIcon className="h-[13px] w-[13px]" />}
                          </button>
                        </>
                      ) : (
                        <span className="flex-1 text-xs text-muted/70">{t("مفيش تسجيل")}</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        );
      })}

      {menu.node}
      {sheet && (
        <MonthSheet
          years={years}
          yearCounts={yearCounts}
          year={year}
          counts={counts}
          loading={!yearItems}
          month={activeMonth}
          onYear={(y) => {
            setWantEdge("last");
            setMonth(null);
            setYear(y);
          }}
          onMonth={(m) => {
            setMonth(m);
            setSheet(false);
          }}
          onClose={() => setSheet(false)}
        />
      )}
    </div>
  );
}

function MonthSheet({
  years,
  yearCounts,
  year,
  counts,
  loading,
  month,
  onYear,
  onMonth,
  onClose,
}: {
  years: number[];
  yearCounts: Record<number, number>;
  year: number | null;
  counts: Map<number, number>;
  loading: boolean;
  month: number | null;
  onYear: (y: number) => void;
  onMonth: (m: number) => void;
  onClose: () => void;
}) {
  const { t, lang, toArabicDigits, hijriMonthName } = useL();
  const titleId = useId();
  useBackClose(true, onClose);
  useEffect(() => {
    const unlock = lockScroll();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => {
      unlock();
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  // الشهور اللي بعد آخر شهر فيه تسجيلات في أحدث سنة: «لسه»
  const latest = year === years[0] ? Math.max(0, ...counts.keys()) : 12;

  return (
    <>
      <div aria-hidden onClick={onClose} className="fixed inset-0 z-[60] bg-[rgba(10,16,13,.5)]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-x-0 bottom-0 z-[61] flex max-h-[85dvh] flex-col gap-4 overflow-y-auto rounded-t-[28px] bg-raised px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2.5 text-text shadow-float"
      >
        <div aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-fg/15" />
        <h2 id={titleId} className="text-lg font-bold">
          {t("اختار الشهر")}
        </h2>
        <div className="relative -mx-4">
        <div className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {years.map((y) => {
            const on = y === year;
            return (
              <button
                key={y}
                type="button"
                onClick={() => onYear(y)}
                aria-pressed={on}
                className={`flex h-[54px] w-[76px] flex-none flex-col items-center justify-center gap-px rounded-2xl ${on ? "bg-accent text-[#fff] dark:text-accent-ink" : "border border-line bg-surface"}`}
              >
                <b className="text-[15px] font-bold leading-[19px]">{lang === "en" ? y : toArabicDigits(y)}</b>
                {yearCounts[y] ? <span className="text-[10px] leading-[13px] opacity-75">{prayersCount(yearCounts[y], lang, toArabicDigits)}</span> : null}
              </button>
            );
          })}
        </div>
        {/* إن فيه سنين تانية لو سحبت */}
        <span aria-hidden className="pointer-events-none absolute inset-y-0 end-0 w-14 bg-gradient-to-r from-raised to-transparent ltr:bg-gradient-to-l" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
            const n = counts.get(m) ?? 0;
            const on = m === month;
            if (loading)
              return <span key={m} className="h-16 animate-pulse rounded-2xl bg-fg/5 motion-reduce:animate-none" />;
            if (!n)
              return (
                <span
                  key={m}
                  className={`flex h-16 flex-col items-center justify-center rounded-2xl text-[13px] text-muted/70 ${m > latest ? "border border-dashed border-line" : "bg-surface opacity-70"}`}
                >
                  {hijriMonthName(m)}
                  <span className="text-[10px]">{m > latest ? t("لسه") : t("مفيش")}</span>
                </span>
              );
            return (
              <button
                key={m}
                type="button"
                onClick={() => onMonth(m)}
                aria-pressed={on}
                className={`flex h-16 flex-col items-center justify-center gap-px rounded-2xl ${on ? "bg-accent text-[#fff] dark:text-accent-ink" : "border border-line bg-raised"}`}
              >
                <span className="text-[13px] font-bold">{hijriMonthName(m)}</span>
                <span className="text-[11px] opacity-75">{prayersCount(n, lang, toArabicDigits)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** الصلوات بالترتيب، ومتقسمة فترات: نفس الصلاة وأيام قريبة من بعض */
function buildRuns(list: Recording[], lang: string): Run[] {
  // كل صلاة لوحدها: الشيخ ممكن يؤم العشاء الأسبوع كله وفجر يوم واحد جوّاه، فميتقطعش أسبوع العشاء
  const byPrayer = new Map<string, Recording[]>();
  for (const r of list) byPrayer.set(r.prayer ?? "", [...(byPrayer.get(r.prayer ?? "") ?? []), r]);
  const runs: { prayer?: Prayer; items: Recording[] }[] = [];
  for (const recs of byPrayer.values()) {
    const sorted = [...recs].sort((a, b) => (a.hijriDay ?? 0) - (b.hijriDay ?? 0));
    let cur: { prayer?: Prayer; items: Recording[] } | null = null;
    for (const r of sorted) {
      const lastDay = cur?.items[cur.items.length - 1]?.hijriDay ?? -99;
      if (cur && (r.hijriDay ?? 0) - lastDay <= MAX_GAP) cur.items.push(r);
      else runs.push((cur = { prayer: r.prayer, items: [r] }));
    }
  }
  // بالترتيب: أول يوم في الفترة، وفي نفس اليوم بترتيب الصلوات
  runs.sort(
    (a, b) =>
      (a.items[0].hijriDay ?? 0) - (b.items[0].hijriDay ?? 0) || (a.prayer ? PRAYER_ORDER[a.prayer] : 9) - (b.prayer ? PRAYER_ORDER[b.prayer] : 9),
  );
  const fmt = new Intl.DateTimeFormat(lang === "en" ? "en" : "ar", { weekday: lang === "en" ? "short" : "long", timeZone: "UTC" });
  const weekday = (iso?: string, shift = 0) => {
    if (!iso) return "";
    const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return "";
    d.setUTCDate(d.getUTCDate() + shift);
    return fmt.format(d);
  };
  return runs.map((run) => {
    const byDay = new Map<number, Recording>();
    for (const r of run.items) if (r.hijriDay && !byDay.has(r.hijriDay)) byDay.set(r.hijriDay, r);
    const anchor = run.items.find((r) => r.hijriDay && r.date);
    const from = run.items[0].hijriDay ?? 0;
    const to = run.items[run.items.length - 1].hijriDay ?? from;
    const days: Run["days"] = [];
    if (!from) {
      // تسجيلات من غير يوم: كل واحد في سطر
      run.items.forEach((r, i) => days.push({ day: i + 1, rec: r, weekday: weekday(r.date) }));
    } else {
      for (let d = from; d <= to; d++) {
        const rec = byDay.get(d);
        const wd = rec?.date ? weekday(rec.date) : anchor ? weekday(anchor.date, d - (anchor.hijriDay ?? d)) : "";
        days.push({ day: d, rec, weekday: wd });
      }
    }
    return { ...run, days };
  });
}

/** اسم اليوم في الكبسولة: «أحد» بدل «الأحد» (زي التصميم)، والإنجليزي زي ما هو */
function shortDay(d: string) {
  return d.startsWith("ال") ? d.slice(2) : d;
}

function prayersCount(n: number, lang: string, digits: (n: number) => string) {
  if (lang === "en") return n === 1 ? "1 prayer" : `${n} prayers`;
  if (n === 1) return "صلاة واحدة";
  if (n === 2) return "صلاتين";
  return `${digits(n)} ${n >= 3 && n <= 10 ? "صلوات" : "صلاة"}`;
}

const Arrow = ({ dir }: { dir: "prev" | "next" }) => (
  // قبل = يمين في العربي، شمال في الإنجليزي
  <svg aria-hidden viewBox="0 0 24 24" className={`h-[18px] w-[18px] ${dir === "prev" ? "ltr:rotate-180" : "rtl:rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="m9 6 6 6-6 6" />
  </svg>
);
