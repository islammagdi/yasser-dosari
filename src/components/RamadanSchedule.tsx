"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { IMAMATE_PRAYER_LABELS, NIGHT_PART_RAKAT, nightPartLabel } from "@/lib/imamate";
import type { NightPart } from "@/types";
import { NotificationsButton } from "./NotificationsButton";

export type ScheduleRow = {
  night: number;
  prayer: "taraweeh" | "tahajjud";
  part: NightPart;
  /** وقت البداية التقريبي بتوقيت مكة "20:35" */
  start: string;
  startsAt: string;
  hasRecording: boolean;
};

/** الصلاة بتعتبر خلصت بعد البداية بساعتين */
const DONE_AFTER_MS = 2 * 3600_000;
const TENS = [
  { label: "العشر الأولى", from: 1, to: 10 },
  { label: "العشر الوسطى", from: 11, to: 20 },
  { label: "العشر الأواخر", from: 21, to: 30 },
];

export function RamadanSchedule({
  year,
  rows,
  lastYear,
  lastRows,
  google,
  webcal,
}: {
  year: number;
  rows: ScheduleRow[];
  lastYear: number;
  lastRows: ScheduleRow[];
  google: string;
  webcal: string;
}) {
  const { t, toArabicDigits: ar, en } = useL();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const clock = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    if (en) return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
    return `${ar(h % 12 || 12)}:${String(m).padStart(2, "0").replace(/\d/g, (d) => ar(Number(d)))} ${h < 12 ? "ص" : "م"}`;
  };
  const until = (iso: string) => {
    const min = Math.max(1, Math.round((+new Date(iso) - (now ?? Date.now())) / 60_000));
    const d = Math.floor(min / 1440);
    const h = Math.floor((min % 1440) / 60);
    const m = min % 60;
    if (d >= 2) return t("{d} أيام", { d: ar(d) });
    if (d === 1) return h ? t("يوم و{h} ساعة", { h: ar(h) }) : t("يوم");
    if (h) return m ? t("{h} ساعة و{m} دقيقة", { h: ar(h), m: ar(m) }) : t("{h} ساعة", { h: ar(h) });
    return t("{m} دقيقة", { m: ar(m) });
  };

  const done = (r: ScheduleRow) => !!now && +new Date(r.startsAt) + DONE_AFTER_MS < now;
  const next = now ? rows.find((r) => !done(r)) : undefined;
  const nights = new Set(rows.map((r) => r.night)).size;
  const countOf = (p: ScheduleRow["prayer"]) => new Set(rows.filter((r) => r.prayer === p).map((r) => r.night)).size;
  const label = (r: ScheduleRow) => `${t(nightPartLabel(r.prayer, r.part, r.night))} · ${t("{n} ركعات", { n: ar(NIGHT_PART_RAKAT[r.part]) })}`;
  const btn = "flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-semibold";

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-8 px-4 pb-16 pt-4 sm:gap-10 sm:px-6 lg:px-10 lg:pt-8">
      <header className="flex flex-col gap-2.5">
        <span className="text-xs font-semibold text-gold">
          {t("رمضان {y} هـ", { y: ar(year) })} · {t("حسب جدول رئاسة الشؤون الدينية")}
        </span>
        <h1 className="font-ruqaa text-[44px] font-bold leading-[1.15] sm:text-7xl">
          {en ? (
            <>
              <span className="text-gold-soft">Taraweeh</span> <span className="text-[#F4EEE1]">schedule</span>
            </>
          ) : (
            <>
              <span className="text-gold-soft">جدول</span> <span className="text-[#F4EEE1]">التراويح والتهجد</span>
            </>
          )}
        </h1>
        {rows.length > 0 && (
          <>
            <p className="max-w-[640px] text-[15px] leading-relaxed text-muted sm:text-[17px]">
              {t("الليالي اللي يؤم فيها الشيخ ياسر الدوسري في المسجد الحرام، والجزء اللي هيصليه في كل ليلة. المواعيد تقريبية بتوقيت مكة.")}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-2 text-[13px]">
              <span className="rounded-full border border-line bg-surface px-3.5 py-1.5">{t("{n} ليلة", { n: ar(nights) })}</span>
              {countOf("taraweeh") > 0 && <span className="rounded-full bg-gold/10 px-3.5 py-1.5 text-gold-soft">● {t("{n} تراويح", { n: ar(countOf("taraweeh")) })}</span>}
              {countOf("tahajjud") > 0 && <span className="rounded-full bg-[#7896D2]/15 px-3.5 py-1.5 text-[#B9C9EA]">● {t("{n} تهجد", { n: ar(countOf("tahajjud")) })}</span>}
            </div>
          </>
        )}
      </header>

      {rows.length === 0 ? (
        <>
          <section className="relative isolate flex flex-col items-center gap-3.5 overflow-hidden rounded-3xl border border-dashed border-gold-soft/40 bg-surface/55 px-5 py-8 text-center sm:rounded-[32px] sm:px-12 sm:py-16">
            <div aria-hidden="true" className="pattern-stars absolute inset-0 -z-10 opacity-60" />
            <svg aria-hidden="true" viewBox="0 0 120 120" className="h-16 w-16 sm:h-[88px] sm:w-[88px]">
              <path d="M84 96A48 48 0 1 1 72 18a38 38 0 1 0 12 78z" fill="#F3E2B8" />
            </svg>
            <b className="text-[22px] font-semibold leading-snug sm:text-[28px]">{t("جدول رمضان {y} لسه ما اتعلنش", { y: ar(year) })}</b>
            <p className="max-w-[520px] text-[15px] leading-loose text-muted sm:text-[17px]">
              {t("رئاسة الشؤون الدينية بتعلن جدول أئمة التراويح والتهجد قبل رمضان بأيام. أول ما ينزل، هتلاقي هنا كل ليالي الشيخ والجزء اللي هيصليه في كل ليلة.")}
            </p>
            <div className="mt-2 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
              <NotificationsButton sheet label={t("ذكّرني أول ما الجدول ينزل")} className={`${btn} w-full bg-gold text-gold-ink`} />
              <a href={google} target="_blank" rel="noopener noreferrer" className={`${btn} border border-gold-soft/35`}>
                {t("اشترك في التقويم")}
              </a>
            </div>
          </section>
          {lastRows.length > 0 && (
            <section className="flex flex-col gap-3.5">
              <h2 className="heading-4 sm:heading-3">{t("جدول رمضان اللي فات")}</h2>
              <div className="flex flex-wrap gap-2.5">
                {lastRows.map((r) => (
                  <Link
                    key={`${r.night}-${r.prayer}-${r.part}`}
                    href={`/nights/${lastYear}/${r.night}`}
                    className="flex min-w-16 flex-col items-center gap-0.5 rounded-2xl border border-line bg-surface px-2 py-2.5 hover:border-gold/50 sm:min-w-[76px]"
                  >
                    <span className="font-ruqaa text-2xl leading-none">{ar(r.night)}</span>
                    <span className="text-[11px] text-muted">{t(IMAMATE_PRAYER_LABELS[r.prayer])}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          {next && (
            <section className="relative isolate flex flex-col gap-4 overflow-hidden rounded-3xl border border-gold-soft/30 bg-[linear-gradient(115deg,#1E4A3C_0%,#143A2E_55%,#0F241D_100%)] p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:rounded-[32px] sm:px-10 sm:py-8">
              <div aria-hidden="true" className="pattern-stars absolute inset-0 -z-10 opacity-50" />
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-gold">
                  {+new Date(next.startsAt) <= (now ?? 0) ? t("بيتصلّى دلوقتي") : t("الليلة الجاية · بعد {time}", { time: until(next.startsAt) })}
                </span>
                <b className="text-2xl font-semibold leading-snug sm:text-[30px]">
                  {t("ليلة {n}", { n: ar(next.night) })} · {t(IMAMATE_PRAYER_LABELS[next.prayer])}
                </b>
                <span className="text-[15px] text-muted">
                  {label(next)} · {t("حوالي {time} بتوقيت مكة", { time: clock(next.start) })}
                </span>
              </div>
              <div className="flex gap-2.5">
                <div className="flex-1 sm:flex-none">
                  <NotificationsButton sheet label={t("ذكّرني قبلها")} className={`${btn} w-full bg-gold text-gold-ink`} />
                </div>
                <a href={google} target="_blank" rel="noopener noreferrer" className={`${btn} flex-1 border border-gold-soft/35 sm:flex-none`}>
                  {t("أضفها للتقويم")}
                </a>
              </div>
            </section>
          )}

          <div className="flex flex-col-reverse gap-7 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10">
            <div className="flex flex-col gap-7">
              {TENS.map((g) => {
                const list = rows.filter((r) => r.night >= g.from && r.night <= g.to);
                if (!list.length) return null;
                return (
                  <section key={g.label} className="flex flex-col gap-3">
                    <div className="flex items-end justify-between">
                      <h2 className="heading-4 sm:heading-3">{t(g.label)}</h2>
                      <span className="text-[13px] text-muted">{t("{n} ليالي", { n: ar(new Set(list.map((r) => r.night)).size) })}</span>
                    </div>
                    <ol className="flex flex-col gap-2.5">
                      {list.map((r) => {
                        const past = done(r);
                        const isNext = r === next;
                        const tah = r.prayer === "tahajjud";
                        return (
                          <li
                            key={`${r.night}-${r.prayer}-${r.part}`}
                            className={`grid grid-cols-[56px_minmax(0,1fr)] items-center gap-3 rounded-[20px] border p-3.5 sm:grid-cols-[88px_minmax(0,1fr)_auto] sm:gap-5 sm:rounded-[22px] sm:px-5 sm:py-4 ${
                              isNext
                                ? "border-gold-soft/50 bg-[linear-gradient(135deg,rgb(var(--c-gold)/0.16),rgb(21_33_28/0.92))]"
                                : past
                                  ? "border-line bg-surface"
                                  : "border-line bg-surface/35"
                            }`}
                          >
                            <div className="flex flex-col items-center gap-0.5">
                              <span className="text-[11px] text-muted">{t("ليلة")}</span>
                              <span className={`font-ruqaa text-[34px] font-bold leading-none sm:text-5xl ${isNext ? "text-gold-soft" : past ? "text-muted" : "text-[#F4EEE1]"}`}>{ar(r.night)}</span>
                            </div>
                            <div className="flex min-w-0 flex-col gap-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <b className="font-semibold">{t(IMAMATE_PRAYER_LABELS[r.prayer])}</b>
                                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tah ? "bg-[#7896D2]/15 text-[#B9C9EA]" : "bg-gold/15 text-gold-soft"}`}>~ {clock(r.start)}</span>
                              </div>
                              <span className="text-sm">{label(r)}</span>
                              <span className="text-xs text-muted">
                                {tah
                                  ? t("فجر {d} رمضان، بعد نص الليل", { d: ar(r.night) })
                                  : t("مساء {d} رمضان، بعد العشاء", { d: ar(Math.max(1, r.night - 1)) })}
                              </span>
                            </div>
                            {past || r.hasRecording ? (
                              <Link
                                href={`/nights/${year}/${r.night}`}
                                className={`${btn} col-span-2 border border-line-strong bg-raised text-gold-soft sm:col-span-1`}
                              >
                                {t("اسمع الليلة")}
                              </Link>
                            ) : (
                              <div className="col-span-2 sm:col-span-1">
                                <NotificationsButton
                                  sheet
                                  label={isNext ? t("الليلة · بعد {time}", { time: until(r.startsAt) }) : t("ذكّرني")}
                                  className={`${btn} w-full ${isNext ? "bg-gold text-gold-ink" : "border border-gold-soft/35"}`}
                                />
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                );
              })}
            </div>

            <aside className="flex flex-col gap-4 lg:sticky lg:top-28">
              <div className="flex flex-col gap-3.5 rounded-3xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gold">{t("الشهر كله")}</span>
                  <span className="text-[11px] text-muted">
                    <span className="text-gold-soft">●</span> {t("تراويح")} <span className="text-[#B9C9EA]">●</span> {t("تهجد")}
                  </span>
                </div>
                <ol className="grid grid-cols-6 gap-1.5">
                  {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => {
                    const hit = rows.filter((r) => r.night === n);
                    const isNext = next?.night === n;
                    const past = hit.length > 0 && hit.every(done);
                    const cls = `relative grid h-11 place-items-center rounded-xl text-sm font-semibold ${
                      isNext
                        ? "border-2 border-gold-soft bg-ink text-gold-soft"
                        : hit.length
                          ? past
                            ? "bg-[#2C4A3E] text-text"
                            : "border border-gold-soft/35 bg-gold/15 text-[#F3E2B8]"
                          : "text-muted/40"
                    }`;
                    const dot = hit.length ? (
                      <span aria-hidden className={`absolute bottom-1 h-[5px] w-[5px] rounded-full ${hit.some((r) => r.prayer === "tahajjud") ? "bg-[#B9C9EA]" : "bg-gold-soft"}`} />
                    ) : null;
                    return (
                      <li key={n}>
                        {hit.length ? (
                          <Link href={`/nights/${year}/${n}`} className={cls}>
                            {ar(n)}
                            {dot}
                          </Link>
                        ) : (
                          <span className={cls}>{ar(n)}</span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
              <div className="flex flex-col gap-2.5 rounded-3xl border border-gold-soft/30 bg-[linear-gradient(160deg,#1E4A3C,#0F241D)] p-5">
                <span className="text-xs font-semibold text-gold">{t("اشترك في التقويم")}</span>
                <b className="font-semibold leading-relaxed">{t("كل ليالي الشيخ تنزل في تقويم جوالك، بتنبيه قبل الصلاة")}</b>
                <div className="mt-1 flex flex-wrap gap-2">
                  <a href={google} target="_blank" rel="noopener noreferrer" className={`${btn} bg-gold text-gold-ink`}>
                    {t("تقويم Google")}
                  </a>
                  <a href={webcal} className={`${btn} border border-gold-soft/35`}>
                    {t("الآيفون")}
                  </a>
                </div>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
