"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { ImamatePrayer, ImamateSlot, Recording } from "@/types";
import { AFTER_ADHAN_MIN, addDays, hijriToIso, isNowLive, makkahTime, makkahToday, nextSlot, type PrayerTimes } from "@/lib/imamate";
import { MAKKAH_LIVE_URL } from "@/lib/site";
import { enablePush, pushState, pushTopics, setPushTopics, type PushState } from "@/lib/push/client";
import { usePlayer } from "./PlayerProvider";
import { PauseIcon, PlayIcon } from "./icons";
import { coverWords } from "./TextCover";

const STAR = "M12 2.2l2.9 2.9h4v4L21.8 12l-2.9 2.9v4h-4L12 21.8l-2.9-2.9h-4v-4L2.2 12l2.9-2.9v-4h4z";
const FIVE = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
/** مكان كل صلاة على القوس (من التصميم): الفجر على أول القوس والعشاء قرب آخره */
const ARC_T: Record<(typeof FIVE)[number], number> = { fajr: 0.06, dhuhr: 0.42, asr: 0.6, maghrib: 0.8, isha: 0.93 };
/** لو مواقيت اليوم مجتش (Aladhan وقع): مواقيت مكة التقريبية */
const FALLBACK: Record<(typeof FIVE)[number], string> = { fajr: "05:20", dhuhr: "12:20", asr: "15:35", maghrib: "17:55", isha: "19:25" };
const DAYS_AR = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const DAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// القوس: نفس منحنى التصميم (عرض ٣٢٦ وارتفاع ١٠٠)، والنقط بتتحط بالنسبة المئوية عشان يتمدّد مع عرض الشاشة
const W = 326;
const P0 = [318, 78];
const P1 = [163, -6];
const P2 = [8, 78];
function bez(t: number) {
  const x = (1 - t) ** 2 * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0];
  const y = (1 - t) ** 2 * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1];
  return { x, y };
}

const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** وقت اليوم (بتوقيت مكة) ← مكانه على القوس، بالتقسيط بين الصلوات */
function timeToT(hhmm: string, adhan: Record<(typeof FIVE)[number], string>): number {
  const x = mins(hhmm);
  const pts: [number, number][] = [[0, 0], ...FIVE.map((p) => [mins(adhan[p]), ARC_T[p]] as [number, number]), [24 * 60, 1]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, t0] = pts[i - 1];
    const [x1, t1] = pts[i];
    if (x <= x1) return x1 === x0 ? t1 : t0 + ((x - x0) / (x1 - x0)) * (t1 - t0);
  }
  return 1;
}

/** "19:44" ← "٧:٤٤ م" */
function clock(hhmm: string, en: boolean, digits: (n: number) => string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const h12 = h % 12 || 12;
  const mm = String(m).padStart(2, "0");
  if (en) return `${h12}:${mm} ${h < 12 ? "AM" : "PM"}`;
  return `${digits(h12)}:${[...mm].map((c) => digits(Number(c))).join("")} ${h < 12 ? "ص" : "م"}`;
}

/** وقت بتوقيت مكة (+٣ طول السنة) ← لحظة فعلية */
const makkahInstant = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+03:00`).getTime();

/**
 * «مسار اليوم» فوق الرئيسية على الموبايل:
 * - الشيخ في الجدول (النهارده أو بعدين في الأسبوع): اسم الصلاة والعدّ التنازلي، قوس اليوم بالصلوات، أيام الأسبوع، ونبّهني + الجدول.
 * - مش في جدول الأسبوع: آخر صلاة أمّ بيها الشيخ، بزرار تشغيل.
 * كله بيتحسب في المتصفح (بتوقيت مكة)، عشان الصفحة متتخزّنش بوقت قديم.
 */
export function NowCard({ slots: given, times, last }: { slots: ImamateSlot[]; times: PrayerTimes; last: Recording | null }) {
  const l = useL();
  const { t, en, toArabicDigits } = l;
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  if (!now) return <div aria-hidden className="mx-4 h-[214px] animate-pulse rounded-[28px] bg-[#163C30]/80" />;

  // المواعيد اللي من غير وقت (Aladhan وقع وقت بناء الصفحة): نكمّلها بالمواقيت التقريبية،
  // عشان الصلاة تعدّي بعد ما تخلص مش بنهاية اليوم
  const slots = given.map((s) => {
    if (s.start || !(s.prayer in FALLBACK)) return s;
    const start = times[s.date]?.[s.prayer] ?? FALLBACK[s.prayer as (typeof FIVE)[number]];
    const end = mins(start) + AFTER_ADHAN_MIN;
    return { ...s, start, time: `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}` };
  });
  const today = makkahToday(now);
  const wd = new Date(`${today}T12:00:00Z`).getUTCDay();
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(today, i - wd));
  const real = slots.filter((s) => !s.backup);
  const slot = nextSlot(slots, now);
  const live = real.find((s) => isNowLive(s, now)) ?? null;
  const shown = live ?? (slot && slot.date <= weekDates[6] ? slot : null);
  const onDays = weekDates.map((d) => real.some((s) => s.date === d));
  const digits = (n: number) => toArabicDigits(n);

  const week = (label: string) => (
    <div className={`flex flex-col gap-1.5 border-t border-[#E7CD94]/[0.16] ${shown ? "pt-2" : "mt-2 pt-3"}`}>
      <span className="text-[11px] leading-[15px] text-[#F4EEE1]/75">{label}</span>
      <div className="flex gap-0.5">
        {weekDates.map((d, i) => {
          const cur = d === today;
          return (
            <span key={d} aria-current={cur ? "date" : undefined} className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 ${cur ? "bg-[#E7CD94]/[0.16]" : ""}`}>
              <span className={`text-[10px] leading-[13px] ${cur ? "font-bold text-[#F4EEE1]" : "text-[#F4EEE1]/60"}`}>{(en ? DAYS_EN : DAYS_AR)[i]}</span>
              <span className={`h-1.5 w-1.5 rounded-full ${onDays[i] ? "bg-[#E7CD94]" : "bg-[#F4EEE1]/[0.18]"}`} />
            </span>
          );
        })}
      </div>
    </div>
  );

  // لينك صغير للجدول كله فوق الكارت، لما يكون فيه مواعيد جاية (حتى لو مش في الأسبوع ده)
  const hasUpcoming = real.some((s) => s.date >= today);
  const scheduleLink = (
    <Link href="/imamate" className="-my-2 -me-1 flex items-center gap-1 px-1 py-2 text-[11px] font-semibold leading-4 text-[#E7CD94]">
      {t("الجدول كله")}
      <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5 ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m15 6-6 6 6 6" />
      </svg>
    </Link>
  );

  if (!shown) {
    return (
      <Shell label={t("آخر ما أمّ به الشيخ")} end={hasUpcoming ? scheduleLink : undefined}>
        {last ? <LastPrayer r={last} /> : <p className="text-sm leading-6 text-[#F4EEE1]/80">{t("مفيش إمامة متعلنة دلوقتي، والجدول بينزل كل أسبوع.")}</p>}
        {week(t("مش في جدول الأسبوع ده"))}
      </Shell>
    );
  }

  // مواقيت النهارده (وقت الأذان): من Aladhan، أو من مواعيد الجدول، أو التقريبية
  const day = times[today] ?? {};
  const adhan = Object.fromEntries(FIVE.map((p) => [p, day[p] ?? real.find((s) => s.date === today && s.prayer === p)?.start ?? FALLBACK[p]])) as Record<(typeof FIVE)[number], string>;
  const isToday = shown.date === today;
  const startHHMM = shown.start ?? (shown.prayer in ARC_T ? (shown.date === today ? adhan : { ...FALLBACK, ...(times[shown.date] ?? {}) })[shown.prayer as (typeof FIVE)[number]] : undefined);
  const name = shown.prayer === "jumuah" ? t("الجمعة") : l.prayerTitle(shown.prayer).replace(/^(صلاة|Prayer)\s*/, "").replace(/\s*Prayer$/, "");

  // العدّ التنازلي لحد الأذان: "٣:١٢ ساعة" أو "٤٥ دقيقة"
  let count: { big: string; unit: string } | null = null;
  if (!live && isToday && startHHMM) {
    const left = Math.max(0, Math.round((makkahInstant(shown.date, startHHMM) - now.getTime()) / 60_000));
    count =
      left >= 60
        ? { big: en ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : `${digits(Math.floor(left / 60))}:${[...String(left % 60).padStart(2, "0")].map((c) => digits(Number(c))).join("")}`, unit: t("ساعة") }
        : { big: en ? String(left) : digits(left), unit: t("دقيقة") };
  }

  const head = live ? t("الآن في المسجد الحرام") : isToday ? t("الشيخ في الجدول النهارده") : t("الإمامة الجاية");

  return (
    <Shell label={head} dot={live ? "live" : "on"}>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] leading-[18px] text-[#F4EEE1]/75">{live ? t("بيؤم صلاة") : t("يؤم صلاة")}</div>
          <div className="truncate text-[44px] leading-[1.05] text-[#F4EEE1] rtl:font-ruqaa ltr:text-[38px] ltr:font-bold">{name}</div>
        </div>
        <div className="shrink-0 text-end">
          {live ? (
            <div className="text-[30px] font-bold leading-[34px] text-[#F4EEE1]">{t("الآن")}</div>
          ) : count ? (
            <>
              <div className="text-[11px] leading-[15px] text-[#F4EEE1]/60">{t("بعد")}</div>
              <div className="text-[30px] font-bold leading-[34px] text-[#F4EEE1] tabular-nums">{count.big}</div>
              <div className="text-[10px] leading-[13px] text-[#F4EEE1]/60">
                {count.unit}
                {startHHMM && ` · ${t("الأذان")} ${clock(startHHMM, en, digits)}`}
              </div>
            </>
          ) : (
            <>
              <div className="text-[18px] font-bold leading-6 text-[#F4EEE1]">{l.relativeDayLabel(shown.date, now)}</div>
              {startHHMM && (
                <div className="text-[10px] leading-[13px] text-[#F4EEE1]/60">
                  {t("الأذان")} {clock(startHHMM, en, digits)}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {(isToday || live) && <DayArc adhan={adhan} now={makkahTime(now)} sheikh={real.filter((s) => s.date === today)} friday={wd === 5} digits={digits} />}

      {week(t("الأسبوع ده"))}

      <div className="mt-1 flex gap-2">
        {live && MAKKAH_LIVE_URL ? (
          <a href={MAKKAH_LIVE_URL} target="_blank" rel="noopener noreferrer" className="flex h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-[#CDAA62] text-sm font-bold text-[#1A1408]">
            <span aria-hidden className="h-2 w-2 rounded-full bg-[#1A1408]" />
            {t("شاهد البث المباشر")}
          </a>
        ) : (
          <NotifyButton />
        )}
        <Link href="/imamate" className="flex h-[46px] items-center rounded-full border border-[#E7CD94]/35 px-4 text-[13px] font-semibold text-[#F4EEE1]">
          {t("الجدول")}
        </Link>
      </div>
    </Shell>
  );
}

function Shell({ label, dot, children, end }: { label: string; dot?: "on" | "live"; children: React.ReactNode; end?: React.ReactNode }) {
  return (
    <section aria-label={label} className="relative mx-4 overflow-hidden rounded-[28px] bg-[linear-gradient(165deg,#245A49_0%,#163C30_55%,#0F2A21_100%)] px-4 pb-4 pt-[18px] text-[#F4EEE1] shadow-[0_24px_50px_-30px_rgba(15,42,33,.9)]">
      <svg aria-hidden viewBox="0 0 80 80" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full opacity-[0.07]">
        <g fill="none" stroke="#E7CD94" strokeWidth=".5">
          <path d="M20 20h40v40H20z" />
          <path d="M40 11.7 68.3 40 40 68.3 11.7 40z" />
        </g>
      </svg>
      <div className="relative flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold leading-4 text-[#E7CD94]">
            {dot === "on" && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#E7CD94] shadow-[0_0_0_3px_rgba(231,205,148,.25)]" />}
            {dot === "live" && (
              <span aria-hidden className="relative flex h-1.5 w-1.5">
                <span className="absolute inset-0 animate-ping rounded-full bg-[#E7CD94]/70 motion-reduce:animate-none" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-[#E7CD94]" />
              </span>
            )}
            {label}
          </span>
          {end}
        </div>
        {children}
      </div>
    </section>
  );
}

/** قوس اليوم: الصلوات الخمس، اللي عدّى منها مليان، صلاة الشيخ بنجمة، ونقطة «دلوقتي» فوقها الساعة */
function DayArc({
  adhan,
  now,
  sheikh,
  friday,
  digits,
}: {
  adhan: Record<(typeof FIVE)[number], string>;
  now: string;
  sheikh: ImamateSlot[];
  friday: boolean;
  digits: (n: number) => string;
}) {
  const l = useL();
  const { en } = l;
  const nowT = timeToT(now, adhan);
  const nowP = bez(nowT);
  // صلوات الشيخ اللي مش من الخمسة (التراويح والتهجد): نقطة زيادة في مكان وقتها
  const marks: { key: string; label: string; t: number; star: boolean }[] = FIVE.map((p) => {
    const isJumuah = friday && p === "dhuhr";
    const star = sheikh.some((s) => s.prayer === p || (isJumuah && s.prayer === "jumuah"));
    return { key: p, label: isJumuah ? l.t("الجمعة") : shortName(p, l), t: ARC_T[p], star };
  });
  for (const s of sheikh) {
    if (s.prayer in ARC_T || s.prayer === "jumuah") continue;
    if (s.start) marks.push({ key: s.id, label: shortName(s.prayer, l), t: timeToT(s.start, adhan), star: true });
  }
  const pct = (x: number) => `${(x / W) * 100}%`;
  // في الإنجليزي القوس بيمشي من الشمال لليمين
  const X = (x: number) => (en ? W - x : x);
  const d = en ? `M${W - 318} 78Q${W - 163} -6 ${W - 8} 78` : "M318 78Q163 -6 8 78";

  return (
    <div className="relative -mx-1 mt-1.5 h-[112px]" aria-hidden>
      <svg viewBox={`0 0 ${W} 100`} preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[100px] w-full overflow-visible">
        <path d={d} fill="none" stroke="rgba(231,205,148,.28)" strokeWidth="2" strokeDasharray="3 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <path d={d} fill="none" stroke="#E7CD94" strokeWidth="2.5" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.round(nowT * 100)} 100`} vectorEffect="non-scaling-stroke" />
      </svg>
      {marks.map((m) => {
        const p = bez(m.t);
        const past = m.t < nowT;
        return (
          <span key={m.key}>
            {m.star ? (
              <span className="absolute grid h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-[#E7CD94] bg-[#0F2A21]" style={{ left: pct(X(p.x)), top: p.y }}>
                <svg viewBox="0 0 24 24" className="h-3 w-3">
                  <path d={STAR} fill="#E7CD94" />
                </svg>
              </span>
            ) : (
              <span
                className={`absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] ${past ? "border-[#E7CD94] bg-[#E7CD94]" : "border-[#E7CD94]/55 bg-[#0F2A21]"}`}
                style={{ left: pct(X(p.x)), top: p.y }}
              />
            )}
            <span
              className={`absolute -translate-x-1/2 whitespace-nowrap text-[10px] leading-[13px] ${m.star ? "font-bold text-[#E7CD94]" : "text-[#F4EEE1]/60"}`}
              style={{ left: pct(X(p.x)), top: p.y + 12 }}
            >
              {m.label}
            </span>
          </span>
        );
      })}
      <span className="absolute h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#E7CD94]/[0.18]" style={{ left: pct(X(nowP.x)), top: nowP.y }} />
      <span className="absolute h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F4EEE1]" style={{ left: pct(X(nowP.x)), top: nowP.y }} />
      <span
        className="absolute -translate-x-1/2 whitespace-nowrap rounded-full border border-[#E7CD94]/35 bg-[#0F2A21]/85 px-[7px] py-0.5 text-[10px] font-semibold leading-[13px] text-[#F4EEE1]"
        style={{ left: pct(X(nowP.x)), top: nowP.y - 30 }}
        title={l.t("بتوقيت مكة")}
      >
        {clock(now, en, digits)}
      </span>
    </div>
  );
}

function shortName(p: ImamatePrayer, l: ReturnType<typeof useL>) {
  return l.prayerTitle(p).replace(/^صلاة\s*/, "").replace(/\s*Prayer$/, "");
}

/** آخر صلاة أمّ بيها الشيخ (لما ميكونش في جدول الأسبوع): تاريخها، اسمها، وزرار تشغيل */
function LastPrayer({ r }: { r: Recording }) {
  const l = useL();
  const { t, en } = l;
  const p = usePlayer();
  const current = p.current?.id === r.id;
  const iso = r.hijriYear && r.hijriMonth && r.hijriDay ? hijriToIso(r.hijriYear, r.hijriMonth, r.hijriDay) : null;
  let date = "";
  if (iso) {
    try {
      date = new Intl.DateTimeFormat(en ? "en-GB-u-ca-islamic-umalqura-nu-latn" : "ar-SA-u-ca-islamic-umalqura-nu-arab", {
        timeZone: "Asia/Riyadh",
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date(`${iso}T12:00:00+03:00`))
        .replace(/[،,]/g, "");
    } catch {}
  }
  const name = coverWords(r, l).word;
  const meta = [l.recSubtitle(r), l.formatDuration(r.durationSec)].filter(Boolean).join(" · ");
  return (
    <>
      {date && <span className="absolute end-0 top-0 text-[11px] leading-4 text-[#F4EEE1]/60">{date}</span>}
      <div className="mt-2 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] leading-[18px] text-[#F4EEE1]/75">{t("صلاة")}</div>
          <div className="truncate text-[44px] leading-[1.05] text-[#F4EEE1] rtl:font-ruqaa ltr:text-[38px] ltr:font-bold">{name}</div>
          {meta && <div className="mt-0.5 truncate text-xs leading-4 text-[#F4EEE1]/75">{meta}</div>}
        </div>
        <button
          type="button"
          onClick={() => (current ? p.toggle() : p.playQueue([r], 0))}
          aria-label={`${current && p.isPlaying ? t("إيقاف") : t("تشغيل")} ${l.recTitle(r)}`}
          className="grid h-[60px] w-[60px] shrink-0 place-items-center rounded-full bg-[#CDAA62] text-[#1A1408] shadow-[0_10px_24px_-8px_rgba(205,170,98,.7)]"
        >
          {current && p.isPlaying ? <PauseIcon className="h-6 w-6" /> : <PlayIcon className="h-6 w-6" />}
        </button>
      </div>
    </>
  );
}

/** «نبّهني أول ما تبدأ»: يشغّل الإشعارات (ونوع «قبل صلاة الشيخ») بضغطة واحدة */
function NotifyButton() {
  const { t } = useL();
  const [state, setState] = useState<PushState | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushState()
      .then((s) => {
        setState(s);
        setOn(s === "on" && pushTopics().imamate !== false);
      })
      .catch(() => setState("unsupported"));
  }, []);

  const cls = "flex h-[46px] flex-1 items-center justify-center gap-2 rounded-full text-sm font-bold";
  const bell = (filled: boolean) => (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );

  if (on) {
    return (
      <span className={`${cls} border border-[#E7CD94]/35 text-[#E7CD94]`} role="status">
        {bell(true)}
        {t("هنبّهك أول ما تبدأ")}
      </span>
    );
  }
  // المتصفح مش بيدعم، أو محتاج تثبيت، أو محظور: صفحة الجدول فيها الشرح والتقويم
  if (state !== "off" && state !== "on") {
    return (
      <Link href="/imamate" className={`${cls} bg-[#CDAA62] text-[#1A1408]`}>
        {bell(false)}
        {t("نبّهني أول ما تبدأ")}
      </Link>
    );
  }
  const enable = async () => {
    setBusy(true);
    try {
      if (state === "off") {
        const s = await enablePush();
        setState(s);
        if (s !== "on") return;
      }
      const topics = pushTopics();
      if (topics.imamate === false) await setPushTopics({ ...topics, imamate: true });
      setOn(true);
    } catch {
      // التفعيل فشل: الزرار يفضل زي ما هو
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={enable} disabled={busy} className={`${cls} bg-[#CDAA62] text-[#1A1408] disabled:opacity-60`}>
      {bell(false)}
      {busy ? t("جارٍ التفعيل…") : t("نبّهني أول ما تبدأ")}
    </button>
  );
}
