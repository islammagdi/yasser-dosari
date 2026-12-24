"use client";

import { useEffect, useMemo, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { ImamateSlot, Recording } from "@/types";
import { hijriOf, isNowLive, nightPartLabel } from "@/lib/imamate";
import { MAKKAH_LIVE_URL } from "@/lib/site";
import { isPlayable } from "@/lib/labels";
import { usePlayer } from "./PlayerProvider";
import { PauseIcon, PlayIcon } from "./icons";
import { NotificationsButton } from "./NotificationsButton";
import { RamadanKhatma } from "./RamadanKhatma";
import { HomePlaylists } from "./HomePlaylists";

/** ألوان كروت رمضانات سابقة (من نفس عيلة كوفرز القوايم) */
const PAST_TONES = ["#1E4A3C, #0F2A21", "#24384A, #121D28", "#3A2A4A, #1D1426", "#5A3420, #2E1A10"];

export interface RamadanClip {
  id: string;
  title: string;
  poster?: string;
  /** سنة رمضان لو المقطع من ليلة: الريل بيكمّل في مقاطع رمضان دي بس */
  year?: number;
}
export interface RamadanStat {
  slug: string;
  title: string;
  total: number;
}

interface Props {
  taraweeh: Recording[];
  imamate: ImamateSlot[];
  clips: RamadanClip[];
  stats: RamadanStat[];
  /** تسجيلات المصحف: لتشغيل ورد الليلة في بانر الختمة (نفس منطق الورد) */
  wirdItems: Recording[];
}

/** رمضان «الحالي»: لو احنا فعلًا في رمضان (بتوقيت مكة، والليلة بتبدأ من المغرب) */
function liveRamadan(now: Date): { year: number; night: number } | null {
  const h = hijriOf(new Date(now.getTime() + 9 * 3_600_000));
  return h.m === 9 ? { year: h.y, night: h.d } : null;
}

/**
 * رئيسية رمضان: بتظهر بدل الرئيسية العادية طول الشهر (data-season="ramadan").
 * الترتيب: الهيرو (القوس) ← بانر ختمة رمضان ← ليالي رمضان ← المقاطع ← قوايمك ← رمضانات سابقة ← باقي الموقع.
 *
 * برّا رمضان (معاينة بـ ?season=ramadan): بنعرض آخر رمضان عندنا تسجيلاته، كإننا في نصه،
 * عشان الشكل يتراجع بداتا حقيقية.
 */
export function RamadanHome({ taraweeh, imamate, clips, stats, wirdItems }: Props) {
  const { t, toArabicDigits } = useL();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // الليالي اللي ليها تسجيلات، لكل سنة: سنة ← ليلة ← تسجيلات
  const byYear = useMemo(() => {
    const m = new Map<number, Map<number, Recording[]>>();
    for (const r of taraweeh) {
      if (!r.hijriYear || !r.night) continue;
      const y = m.get(r.hijriYear) ?? new Map<number, Recording[]>();
      y.set(r.night, [...(y.get(r.night) ?? []), r]);
      m.set(r.hijriYear, y);
    }
    return m;
  }, [taraweeh]);

  const live = now ? liveRamadan(now) : null;
  const lastYear = Math.max(0, ...byYear.keys());
  const preview = !!now && !live;
  const year = live?.year ?? lastYear;
  const nights = byYear.get(year) ?? new Map<number, Recording[]>();
  const tonight = live?.night ?? Math.min(30, Math.max(0, ...nights.keys()) + 1);

  // آخر ليلة نزلت في رمضان ده، ولو مفيش: أحدث تراويح عندنا
  const before = [...nights.keys()].filter((n) => n < tonight);
  const lastNight = before.length ? Math.max(...before) : Math.max(0, ...nights.keys());
  const latest = nights.get(lastNight)?.[0] ?? taraweeh[0] ?? null;

  // ليالي الشيخ بس (من الجدول أو اللي ليها تسجيل): كل خانة فيها حاجة تتسمع أو جاية.
  // قبل ما الجدول يتعلن ومن غير تسجيلات: الثلاثين ليلة زي ما هي
  const sheikhNights = useMemo(() => {
    const set = new Set<number>(byYear.get(year)?.keys() ?? []);
    for (const s of imamate) if (s.ramadanYear === year && s.ramadanNight) set.add(s.ramadanNight);
    return [...set].filter((n) => n >= 1 && n <= 30).sort((a, b) => a - b);
  }, [byYear, imamate, year]);
  const allThirty = sheikhNights.length === 0;
  const firstNights = allThirty ? Array.from({ length: 20 }, (_, i) => i + 1) : sheikhNights.filter((n) => n <= 20);
  const lastNights = allThirty ? Array.from({ length: 10 }, (_, i) => i + 21) : sheikhNights.filter((n) => n > 20);

  const pastYears = [...byYear.entries()].filter(([y]) => y !== year).sort((a, b) => b[0] - a[0]).slice(0, 4);

  return (
    <div className="flex flex-col gap-16 sm:gap-24">
      <RamadanHero year={year} tonight={tonight} preview={preview} latest={latest} imamate={imamate} now={now} />

      {/* ---------- جملة كبيرة: بعد الهيرو على طول ---------- */}
      <section className="py-2 text-center sm:py-6">
        <p className="mx-auto max-w-[880px] heading-4 sm:heading-2 sm:leading-[1.4]">
          {t("ثلاثون ليلة من المسجد الحرام،")}
          <br />
          <span className="text-fg/30">{t("كل ليلة محفوظة لتعود إليها بعد رمضان.")}</span>
        </p>
      </section>

      {/* ---------- بانر ختمة رمضان ---------- */}
      <RamadanKhatma items={wirdItems} year={year} tonight={tonight} />

      {/* ---------- ليالي رمضان ---------- */}
      <section aria-labelledby="nights-title" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h2 id="nights-title" className="heading-4 sm:heading-3">
              {t("ليالي رمضان")}
            </h2>
            <p className="body-3 text-muted">
              {allThirty ? t("دوس على أي ليلة تسمع التراويح والتهجد بتوعها.") : t("الليالي اللي الشيخ بيصلّيها، دوس على أي ليلة تسمعها.")}
            </p>
          </div>
          <ul className="flex gap-4 caption-5 text-muted">
            <li className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded bg-emerald" />{t("نزلت")}</li>
            <li className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded border-2 border-gold-soft" />{t("الليلة")}</li>
            <li className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded border border-line bg-surface" />{t(allThirty ? "لسه" : "جاية")}</li>
          </ul>
        </div>
        <div className={`grid gap-4 lg:gap-6 ${firstNights.length && lastNights.length ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : ""}`}>
          {firstNights.length > 0 && (
            <ol className="grid grid-cols-5 content-start gap-2 rounded-3xl border border-line bg-surface p-3 sm:gap-2.5 sm:p-6">
              {firstNights.map((n) => (
                <NightCell key={n} n={n} year={year} recs={nights.get(n)} tonight={tonight} linked={!allThirty} />
              ))}
            </ol>
          )}
          {lastNights.length > 0 && (
            <div className="flex flex-col gap-3 rounded-3xl border border-gold/45 bg-night p-3 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="font-ruqaa text-2xl font-bold text-gold-soft sm:text-3xl">{t("العشر الأواخر")}</span>
                <span className="caption-5 text-muted">{t("تراويح وتهجد")}</span>
              </div>
              <ol className="grid grid-cols-5 gap-2">
                {lastNights.map((n) => (
                  <NightCell key={n} n={n} year={year} recs={nights.get(n)} tonight={tonight} linked={!allThirty} compact />
                ))}
              </ol>
            </div>
          )}
        </div>
      </section>

      {/* ---------- المقاطع ---------- */}
      {clips.length > 0 && (
        <section aria-labelledby="ramadan-clips-title" className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <h2 id="ramadan-clips-title" className="heading-4 sm:heading-3">
                {t("أحدث المقاطع")}
              </h2>
              <p className="body-3 text-muted">{t("لحظات قصيرة من صلوات الشيخ، جاهزة لحالة واتساب.")}</p>
            </div>
            <Link href="/clips" className="rounded-full border border-line px-4 py-2 button-sm hover:border-line-strong">
              {t("كل المقاطع")}
            </Link>
          </div>
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-4 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
            {clips.slice(0, 5).map((c) => (
              <li key={c.id} className="w-36 shrink-0 snap-start sm:w-auto">
                <Link href={c.year ? `/clips?c=${c.id}&ramadan=${c.year}` : `/clips?c=${c.id}`} className="group flex flex-col gap-2">
                  <span className="relative block aspect-[9/16] overflow-hidden rounded-2xl border border-line bg-raised">
                    {c.poster && (
                      // eslint-disable-next-line @next/next/no-img-element -- البوستر من R2 مباشرة
                      <img src={c.poster} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
                    )}
                    <span className="absolute bottom-3 start-3 flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-ink">
                      <PlayIcon className="h-4 w-4" />
                    </span>
                  </span>
                  <span className="line-clamp-2 body-5">{c.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------- قوايمك (المفضلة وقوايم الزائر): بتظهر بس لو عنده حاجة ---------- */}
      <HomePlaylists />

      {/* ---------- رمضانات سابقة: كروت على شكل قوس، والسنة بالرقعة ---------- */}
      {pastYears.length > 0 && (
        <section aria-labelledby="past-ramadans-title" className="flex flex-col gap-4 sm:gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <h2 id="past-ramadans-title" className="heading-4 sm:heading-3">
                {t("رمضانات سابقة")}
              </h2>
              <p className="hidden body-3 text-muted sm:block">{t("كل ليالي الشيخ في رمضان السنين اللي فاتت، محفوظة ليلة ليلة.")}</p>
            </div>
            <Link href="/taraweeh" className="rounded-full border border-line px-4 py-2 button-sm hover:border-line-strong">
              {t("كل الأرشيف")}
            </Link>
          </div>
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
            {pastYears.map(([y, ns], i) => (
              <li key={y} className="w-[156px] shrink-0 snap-start sm:w-auto">
                <Link
                  href={`/nights/${y}/${Math.max(...ns.keys())}`}
                  className="relative isolate flex h-[230px] flex-col items-center overflow-hidden rounded-b-[20px] rounded-t-[78px] px-3.5 pb-4 pt-3 text-center text-[#F1EEE6] transition-transform duration-300 ease-out hover:-translate-y-0.5 sm:h-80 sm:rounded-b-[28px] sm:rounded-t-[160px] sm:px-6 sm:pb-6 sm:pt-5"
                  style={{ background: `radial-gradient(90% 60% at 50% 0%, rgb(231 205 148 / 0.18), transparent 70%), linear-gradient(180deg, ${PAST_TONES[i % PAST_TONES.length]})` }}
                >
                  <span aria-hidden className="absolute inset-2 rounded-b-[14px] rounded-t-[90px] border border-gold-soft/[0.22] sm:inset-2.5 sm:rounded-b-[18px] sm:rounded-t-[150px]" />
                  <svg aria-hidden viewBox="0 0 120 120" className="relative mt-4 h-[30px] w-[30px] sm:mt-7 sm:h-11 sm:w-11">
                    <path d="M84 96A48 48 0 1 1 72 18a38 38 0 1 0 12 78z" fill="#E7CD94" />
                  </svg>
                  <span className="relative mt-1.5 caption-4 text-[#F1EEE6]/70 sm:mt-2.5">{t("رمضان")}</span>
                  <span className="relative font-ruqaa text-[44px] font-bold leading-[1.1] text-[#F4EEE1] sm:text-[64px]">{toArabicDigits(y)}</span>
                  <span className="relative mt-auto flex w-full items-center justify-center gap-3 caption-4 text-[#F1EEE6]/75 sm:justify-between">
                    {t("{n} ليلة", { n: toArabicDigits(ns.size) })}
                    <span aria-hidden className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.14] sm:flex">
                      <PlayIcon className="h-4 w-4" />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------- باقي الموقع ---------- */}
      {stats.length > 0 && (
        <section aria-labelledby="rest-title" className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="rest-title" className="heading-4 sm:heading-3">
              {t("تلاوات الشيخ طول السنة")}
            </h2>
            <p className="body-3 text-muted">{t("الفروض والخطب والمصحف وكل الأقسام، موجودة زي ما هي.")}</p>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {stats.map((s) => (
              <li key={s.slug}>
                <Link href={`/${s.slug}`} className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-4 transition-colors duration-300 ease-out hover:border-line-strong sm:px-5">
                  <span className="title-3">{t(s.title)}</span>
                  <span className="caption-2 tabular-nums text-muted">{toArabicDigits(s.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * خانة ليلة: نزلت، أو الليلة، أو جاية (ليلة في جدول الشيخ لسه ما جتش).
 * linked: ليالي الشيخ كلها بتفتح صفحة الليلة (فيها الأجزاء كلها والعدّاد)
 */
function NightCell({ n, year, recs, tonight, linked = false, compact = false }: { n: number; year: number; recs?: Recording[]; tonight: number; linked?: boolean; compact?: boolean }) {
  const { t, toArabicDigits } = useL();
  const base = `flex flex-col items-center justify-center gap-0.5 rounded-2xl ${compact ? "py-2.5" : "py-3 sm:py-4"}`;
  const label = (
    <>
      <span className={compact ? "title-2 font-semibold" : "heading-6"}>{toArabicDigits(n)}</span>
      {!compact && <span className="hidden caption-5 opacity-75 sm:block">{n === tonight ? t("الليلة") : recs ? t("نزلت") : linked ? t("جاية") : " "}</span>}
    </>
  );
  if (recs?.length || linked) {
    const has = !!recs?.length;
    return (
      <li>
        <Link
          href={`/nights/${year}/${n}`}
          aria-label={t("ليلة {n} رمضان", { n: toArabicDigits(n) })}
          className={`${base} ${n === tonight ? "border-2 border-gold-soft text-gold-soft" : has ? "bg-emerald text-[#F1EEE6]" : "border border-dashed border-line-strong text-muted hover:text-text"} transition-transform duration-300 ease-out hover:scale-[1.03] active:scale-[0.98]`}
        >
          {label}
        </Link>
      </li>
    );
  }
  return (
    <li className={`${base} ${n === tonight ? "border-2 border-gold-soft text-gold-soft" : "border border-line bg-ink text-muted/60"}`} aria-current={n === tonight ? "date" : undefined}>
      {label}
    </li>
  );
}

/**
 * الهيرو: على اليمين «ليلة N رمضان» والوصف والأزرار وآخر ليلة نزلت،
 * وعلى الشمال قوس زي أقواس الحرم بيفتح على ليل الحرم (طبقات: سما ونجوم ونور، صورة الشيخ باهتة،
 * هلال، سحب، مآذن)، وجواه «رمضان ١٤٤٨» والآية وكارت العدّاد. وفوانيس منوّرة متعلّقة بتتأرجح.
 * على الموبايل: العنوان والوصف، وبعدين القوس، وبعدين الأزرار.
 */
function RamadanHero({
  year,
  tonight,
  preview,
  latest,
  imamate,
  now,
}: {
  year: number;
  tonight: number;
  preview: boolean;
  latest: Recording | null;
  imamate: ImamateSlot[];
  now: Date | null;
}) {
  const { t, toArabicDigits, recTitle, formatDuration, prayerTitle } = useL();
  const { current, isPlaying, playQueue, toggle } = usePlayer();

  // جدول الليلة: صلوات الشيخ في ليلة رمضان دي (تراويح أو تهجد)
  const tonightSlots = imamate.filter((s) => s.ramadanYear === year && s.ramadanNight === tonight);
  const scheduleOut = imamate.some((s) => s.ramadanYear === year);
  // الجزء اللي الشيخ بيصليه دلوقتي، وإلا أول جزء لسه ما بدأش (للعدّاد)
  const liveSlot = now ? tonightSlots.find((s) => isNowLive(s, now)) : undefined;
  const startOf = (s: ImamateSlot) => (s.start ? Date.parse(`${s.date}T${s.start}:00+03:00`) : null);
  const first = now ? tonightSlots.find((s) => (startOf(s) ?? 0) > now.getTime()) : tonightSlots.find((s) => s.start);
  const at = first ? startOf(first) : null;
  const left = now && at && !liveSlot ? at - now.getTime() : null;
  const slotLabel = (s: ImamateSlot) => `${prayerTitle(s.prayer)}${s.part ? `: ${t(nightPartLabel(s.prayer as "taraweeh" | "tahajjud", s.part, s.ramadanNight))}` : ""}`;
  const clock = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return `${toArabicDigits(h % 12 || 12)}:${toArabicDigits(m).padStart(2, t("٠"))} ${h < 12 ? t("ص") : t("م")}`;
  };
  const parts =
    left !== null && left > 0 && left < 24 * 3600_000
      ? [Math.floor(left / 3600_000), Math.floor((left % 3600_000) / 60_000), Math.floor((left % 60_000) / 1000)]
      : null;

  const isCurrent = !!latest && current?.id === latest.id;
  const playingNow = isCurrent && isPlaying;
  const playLatest = () => latest && (isCurrent ? toggle() : playQueue([latest], 0));

  const title = (
    <h1 id="ramadan-hero-title" className="font-ruqaa text-[56px] font-bold leading-[1.15] sm:whitespace-nowrap sm:text-8xl">
      {tonight > 0 ? (
        <>
          <span className="text-gold-soft">{t("ليلة {n}", { n: toArabicDigits(tonight) })}</span> <span className="text-[#F4EEE1]">{t("رمضان")}</span>
        </>
      ) : (
        <span className="text-gold-soft">{`${t("رمضان")} ${toArabicDigits(year)}`}</span>
      )}
    </h1>
  );
  const lead = (
    <p className="font-quran text-[17px] leading-[30px] text-muted sm:text-xl sm:leading-[30px]">
      {t("كل ليلة يؤمّ فيها الشيخ تنزل هنا بعد الصلاة، ومعها مقاطعها القصيرة لتشاركها.")}
    </p>
  );
  const actions = (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2.5 sm:gap-3 [&>*]:min-w-0">
        <button
          type="button"
          onClick={playLatest}
          disabled={!latest || !isPlayable(latest)}
          className="flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-3 button-sm text-accent-ink shadow-glow transition-colors duration-300 ease-out hover:bg-accent-hover active:scale-[0.98] disabled:opacity-40 sm:h-[52px] sm:text-base sm:leading-6"
        >
          {playingNow ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
          {t("اسمع ليلة أمس")}
        </button>
        <NotificationsButton
          label={t("ذكّرني قبل كل ليلة")}
          sheet
          className="flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line-strong px-3 button-sm text-text transition-colors duration-300 ease-out hover:border-gold/50 sm:h-[52px] sm:text-base sm:leading-6"
        />
      </div>
      {latest && (
        <>
          <span aria-hidden className="h-px bg-gradient-to-l from-line via-line to-transparent" />
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={playLatest}
              disabled={!isPlayable(latest)}
              aria-label={`${playingNow ? t("إيقاف") : t("تشغيل")} ${recTitle(latest)}`}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-gold-soft/35 bg-surface text-gold-soft transition-colors duration-300 ease-out hover:bg-raised active:scale-[0.98] disabled:opacity-40 sm:h-[52px] sm:w-[52px]"
            >
              {playingNow ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
            </button>
            <div className="flex min-w-0 flex-col">
              <span className="caption-3 text-gold">{t("آخر ليلة نزلت")}</span>
              <Link
                href={latest.night && latest.hijriYear ? `/nights/${latest.hijriYear}/${latest.night}` : `/${latest.category}/${latest.id}`}
                className="truncate title-3 font-semibold hover:text-gold-soft"
              >
                {recTitle(latest)}
              </Link>
              {latest.durationSec ? <span className="caption-5 text-muted">{formatDuration(latest.durationSec)}</span> : null}
            </div>
          </div>
        </>
      )}
      {preview && <p className="caption-5 text-muted">{t("معاينة بداتا رمضان {y} هـ", { y: toArabicDigits(year) })}</p>}
    </>
  );

  return (
    <section aria-labelledby="ramadan-hero-title" className="relative grid min-w-0 grid-cols-[minmax(0,1fr)] items-center gap-5 pt-2 lg:grid-cols-[minmax(0,1fr)_560px] lg:gap-14 lg:pt-0">
      {/* النص (على الموبايل: العنوان والوصف فوق القوس، والأزرار تحته) */}
      {/* على الديسكتوب: العمود ده متشال لفوق (مش في نص القوس) عشان «آخر ليلة نزلت» تبان من غير سكرول */}
      <div className="flex max-w-[500px] flex-col gap-4 lg:gap-0 lg:self-start lg:pt-16">
        {title}
        <div className="lg:mt-4">{lead}</div>
        <div className="hidden flex-col gap-6 lg:mt-8 lg:flex">{actions}</div>
      </div>

      {/* القوس */}
      {/* القوس على الديسكتوب: ارتفاعه على قد الشاشة (من غير الهيدر والمشغّل) عشان يبان كله من غير سكرول، بين ٤٨٠ و٦٢٠ */}
      <div className="relative h-[400px] lg:h-[clamp(480px,calc(100svh-290px),620px)]">
        <RamadanArch />
        <Lanterns />

        <div className="absolute inset-x-4 bottom-3 flex flex-col gap-2.5 lg:inset-x-8 lg:bottom-7 lg:gap-3.5">
          {/* «رمضان ١٤٤٨» والآية: على اليمين فوق الكارت، والهلال قصادهم على الشمال (جوه RamadanArch) */}
          <div className="flex flex-col items-start pe-[88px] [text-shadow:0_4px_24px_rgb(0_0_0/0.55)] lg:pe-[170px]">
            <span className="whitespace-nowrap font-ruqaa text-[38px] font-bold leading-[1.15] text-[#F4EEE1] lg:text-[64px]">
              {t("رمضان")} {toArabicDigits(year)}
            </span>
            <p className="font-quran text-base leading-8 text-gold-soft lg:text-2xl lg:leading-[44px]">﴿شَهْرُ رَمَضَانَ ٱلَّذِىٓ أُنزِلَ فِيهِ ٱلْقُرْءَانُ﴾</p>
          </div>

          {/* الليلة: جدول الشيخ والعدّاد */}
          <div className="flex flex-col gap-2.5 rounded-[20px] border border-gold-soft/25 bg-ink/60 p-3.5 backdrop-blur-xl lg:gap-3.5 lg:rounded-3xl lg:p-5" aria-live="polite">
            <div className="flex items-center justify-between">
              <span className="caption-3 text-gold">{t("الليلة")}</span>
              {liveSlot ? (
                <span className="flex items-center gap-1.5 caption-4 font-semibold text-gold-soft">
                  <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-[#E5636B] shadow-[0_0_0_4px_rgb(229_99_107/0.25)]" />
                  {t("الشيخ بيصلّي دلوقتي")}
                </span>
              ) : (
                tonightSlots.length > 0 && (
                  <span className="flex items-center gap-1.5 caption-4 text-gold-soft">
                    <span aria-hidden className="h-2 w-2 rounded-full bg-gold-soft shadow-[0_0_0_4px_rgb(231_205_148/0.2)]" />
                    {t("الشيخ في الجدول")}
                  </span>
                )
              )}
            </div>
            <p className="title-3 font-semibold">
              {liveSlot
                ? slotLabel(liveSlot)
                : tonightSlots.length > 0
                  ? tonightSlots.map(slotLabel).join(t("، "))
                  : scheduleOut
                    ? t("الشيخ مش في جدول الليلة")
                    : t("جدول رمضان لسه متعلنش")}
            </p>
            {parts && (
              <div className="grid grid-cols-3 gap-1.5 text-center lg:gap-2">
                {parts.map((v, i) => (
                  <div key={i} className="rounded-xl border border-gold-soft/10 bg-ink/50 py-2 lg:rounded-2xl lg:py-2.5">
                    <div className="text-[22px] font-semibold leading-7 tabular-nums text-gold-soft lg:text-[30px] lg:leading-9">{toArabicDigits(v).padStart(2, t("٠"))}</div>
                    <div className="caption-5 text-muted">{[t("ساعة"), t("دقيقة"), t("ثانية")][i]}</div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              {liveSlot && MAKKAH_LIVE_URL ? (
                <a href={MAKKAH_LIVE_URL} target="_blank" rel="noopener noreferrer" className="flex min-h-10 items-center gap-2 rounded-full bg-gold px-4 button-sm text-gold-ink hover:bg-gold-soft">
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#E5636B]" />
                  {t("شاهد البث من الحرم")}
                </a>
              ) : (
                <p className="caption-4 text-[#C9D3CC]">
                  {parts && first?.start ? t("{x}، حوالي {time} بتوقيت مكة", { x: slotLabel(first), time: clock(first.start) }) : " "}
                </p>
              )}
              <Link href="/imamate/ramadan" className="shrink-0 button-sm text-gold hover:text-gold-soft">
                {t("جدول التراويح كامل")} ›
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:hidden">{actions}</div>
    </section>
  );
}

/**
 * القوس: ليل الحرم بطبقات. كله زينة (aria-hidden).
 * الترتيب من ورا لقدّام: سما ونجوم ونور ضبابي ← صورة الشيخ باهتة ← الهلال ← سحب ← مآذن بعيدة ← الحرم بأقواسه.
 */
function RamadanArch() {
  const stars: [number, number, number][] = [
    [11, 9, 3], [25, 5, 2], [37, 14, 2], [59, 8, 3], [75, 12, 2], [86, 6, 2], [16, 30, 3], [84, 28, 2], [68, 22, 2], [29, 22, 2], [45, 5, 3], [93, 19, 2], [7, 41, 2], [54, 52, 2],
  ];
  const bokeh: [number, number, number][] = [
    [12, 52, 26], [82, 47, 34], [68, 38, 14], [25, 59, 18], [89, 62, 12], [45, 44, 10],
  ];
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden rounded-t-[180px] rounded-b-[28px] border border-gold-soft/35 bg-[radial-gradient(120%_80%_at_50%_20%,#17372D_0%,#0F241D_45%,#0A1511_100%)] lg:rounded-t-[280px] lg:rounded-b-[36px]">
      <span className="pattern-stars absolute inset-0 opacity-[0.07]" />
      {stars.map(([x, y, r], i) => (
        <span key={i} className="absolute rounded-full bg-[#F3E2B8]" style={{ left: `${x}%`, top: `${y}%`, width: r, height: r, opacity: 0.35 + (i % 4) * 0.15 }} />
      ))}
      {bokeh.map(([x, y, r], i) => (
        <span key={i} className="absolute rounded-full bg-gold-soft/35" style={{ left: `${x}%`, top: `${y}%`, width: r, height: r, filter: `blur(${Math.round(r / 3)}px)` }} />
      ))}

      {/* صورة الشيخ: شفافية خفيفة، وبتختفي لتحت */}
      {/* eslint-disable-next-line @next/next/no-img-element -- زينة خلفية بشفافية، مش محتاجة تحسين */}
      <img
        src="/images/sheikh.jpg"
        alt=""
        style={{ width: "100%", maxWidth: "none" }}
        className="absolute inset-x-0 top-0 h-[78%] w-full object-cover object-[50%_20%] opacity-[0.34] mix-blend-luminosity grayscale-[35%] sepia-[25%] [mask-image:linear-gradient(180deg,#000_35%,transparent_100%)]"
      />

      {/* الهلال: على الشمال قصاد «رمضان ١٤٤٨» */}
      <span className="absolute bottom-[150px] left-[6px] h-[110px] w-[110px] rounded-full bg-gold-soft/[0.14] blur-2xl lg:bottom-[216px] lg:left-5 lg:h-[200px] lg:w-[200px] lg:blur-[36px]" />
      <svg viewBox="0 0 120 120" className="absolute bottom-[172px] left-7 h-[66px] w-[66px] lg:bottom-[252px] lg:left-14 lg:h-[124px] lg:w-[124px]">
        <path d="M84 96A48 48 0 1 1 72 18a38 38 0 1 0 12 78z" fill="#F3E2B8" />
      </svg>

      {/* سحب */}
      <svg viewBox="0 0 560 200" className="absolute left-0 top-[37%] h-auto w-full opacity-50">
        <g fill="#1C3A30">
          <path d="M40 120c0-22 18-38 40-38 8-20 28-32 50-28 14-14 40-14 54 2 22-4 42 10 44 32 18 2 30 16 30 32H40z" />
          <path d="M330 70c0-16 13-28 30-28 6-14 21-22 37-20 10-10 30-10 40 2 16-3 31 8 32 24 13 1 22 12 22 22H330z" opacity=".8" />
        </g>
      </svg>

      {/* مآذن وقباب: طبقة ورا */}
      <svg viewBox="0 0 560 300" preserveAspectRatio="none" className="absolute bottom-0 left-0 h-[47%] w-full">
        <g fill="#163329">
          <path d="M0 300V210h40v-20c0-14 12-26 26-26s26 12 26 26v20h40V300z" />
          <path d="M120 300V120l6-30 6 30v180z" />
          <path d="M116 120h20v8h-20zM118 160h16v6h-16z" />
          <path d="M420 300V110l6-34 6 34v190z" />
          <path d="M416 110h20v8h-20zM418 150h16v6h-16z" />
          <path d="M440 300V220h120v80z" />
        </g>
      </svg>
      {/* الحرم بأقواسه ومآذنه: طبقة قدّام */}
      <svg viewBox="0 0 560 240" preserveAspectRatio="none" className="absolute bottom-0 left-0 h-[37%] w-full">
        <g fill="#0B1713">
          <path d="M0 240V170h560v70z" />
          <path d="M60 170V60l7-36 7 36v110z" />
          <path d="M54 60h26v10H54zM56 100h22v8H56z" />
          <path d="M486 170V60l7-36 7 36v110z" />
          <path d="M480 60h26v10h-26zM482 100h22v8h-22z" />
          <path d="M200 170v-40c0-44 36-80 80-80s80 36 80 80v40z" />
          <path d="M276 50v-26h8v26z" />
          <circle cx="280" cy="18" r="5" />
        </g>
        <g fill="none" stroke="rgb(231 205 148 / 0.18)" strokeWidth="1.2">
          <path d="M20 240v-36a18 18 0 0 1 36 0v36M76 240v-36a18 18 0 0 1 36 0v36M132 240v-36a18 18 0 0 1 36 0v36M392 240v-36a18 18 0 0 1 36 0v36M448 240v-36a18 18 0 0 1 36 0v36M504 240v-36a18 18 0 0 1 36 0v36" />
        </g>
        <g fill="rgb(255 214 120 / 0.55)">
          {[34, 90, 146, 406, 462, 518].map((x) => (
            <rect key={x} x={x} y="214" width="8" height="12" rx="4" />
          ))}
        </g>
      </svg>
    </div>
  );
}

/** فوانيس منوّرة متعلّقة بحبال نازلة من أول الصفحة فوق، وبتتأرجح ببطء (كل واحد بتوقيت مختلف) */
function Lanterns() {
  // [المكان من الشمال، طول الحبل، الحجم، تأخير الحركة] — آخر واحد بيظهر على الديسكتوب بس
  const items: [string, number, number, string, boolean][] = [
    ["9%", 46, 0.75, "0s", false],
    ["78%", 20, 0.7, "-3s", false],
    ["36%", 110, 1, "-4s", true],
  ];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-10 h-[300px] lg:-top-14">
      {items.map(([x, len, k, d, deskOnly], i) => (
        <div key={i} className={`absolute flex-col items-center ${deskOnly ? "hidden lg:flex" : "flex"}`} style={{ left: x, top: len }}>
          {/* الحبل طالع لحد أول الصفحة فوق (والهيدر العايم فوقه) */}
          <span className="absolute bottom-full left-1/2 h-[1600px] w-px -translate-x-1/2 bg-gradient-to-b from-gold/45 to-gold" />
          <svg viewBox="-28 0 56 96" className="lantern-sway block h-auto lg:w-14" style={{ width: 56 * k, animationDelay: d }}>
            <defs>
              <radialGradient id={`lglow${i}`} cx="50%" cy="55%" r="55%">
                <stop offset="0" stopColor="#FFE7A8" />
                <stop offset=".55" stopColor="#E7B95A" />
                <stop offset="1" stopColor="#8A5A16" />
              </radialGradient>
            </defs>
            <circle cx="0" cy="50" r="26" fill="rgb(255 214 120 / 0.18)" />
            <path d="M-7 0h14l5 10h-24z" fill="#B8924A" />
            <path d={"M-17 10h34l-5 56h-24z"} fill={`url(#lglow${i})`} stroke="#B8924A" strokeWidth="1.5" />
            <path d="M-12 10l12 56M12 10 0 66" stroke="#8A6A2E" strokeWidth="1.2" fill="none" />
            <path d="M-12 66h24l-5 10h-14z" fill="#B8924A" />
            <path d="M0 76v12" stroke="#B8924A" strokeWidth="1.5" />
            <circle cx="0" cy="90" r="3" fill="#E7CD94" />
          </svg>
        </div>
      ))}
    </div>
  );
}
