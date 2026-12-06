"use client";

import { useEffect, useMemo, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { IMAMATE_PRAYER_LABELS, NIGHT_PART_RAKAT, nightPartLabel } from "@/lib/imamate";
import { isPlayable } from "@/lib/labels";
import type { NightItem } from "@/lib/ramadanNights";
import { useSeason } from "@/lib/useSeason";
import { useWird } from "@/lib/useWird";
import { usePlayer } from "./PlayerProvider";
import { ClockIcon, PauseIcon, PlayIcon } from "./icons";
import { NotificationsButton } from "./NotificationsButton";

export type NightCell = { night: number; state: "has" | "sched" | "none" };
type Upcoming = { night: number; prayer: "taraweeh" | "tahajjud"; startsAt: string };

/** حالة الجزء اللي لسه تسجيله ما نزلش */
type Pending = "upcoming" | "soon" | "missing";
/** بعد نهاية الصلاة بالمدة دي من غير تسجيل، بنقول «غير متاح» بدل «هينزل قريب» */
const SOON_WINDOW_MS = 18 * 3600_000;

export function NightView({
  year,
  night,
  items,
  prev,
  next,
  grid,
  upcoming,
  surahs,
  clips,
}: {
  year: number;
  night: number;
  items: NightItem[];
  prev: number | null;
  next: number | null;
  grid: NightCell[];
  upcoming: Upcoming[];
  surahs: { n: number; name: string }[];
  clips: { id: string; title: string; poster?: string }[];
}) {
  const { t, toArabicDigits: ar, formatDuration, en, recTitle, recSubtitle } = useL();
  const p = usePlayer();
  const ramadan = useSeason() === "ramadan";
  // الوقت بيتحسب بعد ما الصفحة تفتح، عشان اللي اتخزن على السيرفر ميبقاش قديم
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const [copied, setCopied] = useState(false);

  // ليالي الشيخ بس (فيها تسجيل أو في الجدول)، والليلة المفتوحة دايمًا
  const shown = grid.some((c) => c.state !== "none") ? grid.filter((c) => c.state !== "none" || c.night === night) : grid;

  const queue = useMemo(() => items.flatMap((it) => (it.recording && isPlayable(it.recording) ? [it.recording] : [])), [items]);
  const total = queue.reduce((s, r) => s + (r.durationSec ?? 0), 0);
  const playingHere = !!p.current && queue.some((r) => r.id === p.current!.id);

  const pendingOf = (it: NightItem): Pending | null => {
    if (it.recording) return null;
    if (!now || !it.startsAt || !it.endsAt) return "missing";
    if (now < +new Date(it.startsAt)) return "upcoming";
    if (now < +new Date(it.endsAt) + SOON_WINDOW_MS) return "soon";
    return "missing";
  };
  const live = items.some((it) => pendingOf(it) === "soon");

  // ليلة الشيخ الجاية: بتظهر بس لو مفيش بينها وبين الليلة دي ليالي نزلت
  const nextUp = now ? upcoming.find((u) => +new Date(u.startsAt) > now) : undefined;
  const showNext = !!nextUp && !live && !grid.some((c) => c.night > night && c.night < nextUp.night && c.state === "has");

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

  const itemTitle = (it: NightItem) =>
    it.prayer
      ? `${t(IMAMATE_PRAYER_LABELS[it.prayer])}${it.part ? ` · ${t(nightPartLabel(it.prayer, it.part, night))}` : ""}`
      : (it.recording && (recSubtitle(it.recording) || recTitle(it.recording))) || t("تسجيل الليلة");

  const playAll = () => {
    if (!queue.length) return;
    if (playingHere) p.toggle();
    else p.playQueue(queue, 0);
  };

  const share = async () => {
    const url = window.location.href.split("?")[0];
    const title = t("ليلة {n} رمضان {y} هـ", { n: ar(night), y: ar(year) });
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* المستخدم قفل قايمة المشاركة */
    }
  };

  const last10 = night >= 21;
  const chip = "rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-gold-soft";

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-10 px-4 pb-16 pt-4 sm:gap-14 sm:px-6 lg:px-10 lg:pt-8">
      {/* رجوع + الهيرو */}
      <section className="flex flex-col gap-4 sm:gap-6">
        <Link href="/taraweeh" className="flex w-fit items-center gap-1.5 text-sm font-medium text-muted hover:text-text">
          <span aria-hidden="true">{en ? "←" : "→"}</span>
          {t("ليالي رمضان {y}", { y: ar(year) })}
        </Link>

        <div className="relative isolate overflow-hidden rounded-[28px] border border-gold-soft/30 bg-[linear-gradient(160deg,#1E4A3C_0%,#143A2E_55%,#0F241D_100%)] p-5 sm:rounded-[36px] sm:p-10 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-10 lg:p-12">
          <svg aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full opacity-[0.08]">
            <defs>
              <pattern id="night-stars" width="80" height="80" patternUnits="userSpaceOnUse">
                <g fill="none" stroke="#E7CD94" strokeWidth=".8">
                  <path d="M20 20h40v40H20z" />
                  <path d="M40 11.7 68.3 40 40 68.3 11.7 40z" />
                </g>
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#night-stars)" />
          </svg>
          <div aria-hidden="true" className="absolute -top-20 end-[-60px] -z-10 h-64 w-64 rounded-full bg-gold-soft/15 blur-[60px] sm:h-96 sm:w-96" />
          <svg aria-hidden="true" viewBox="0 0 120 120" className="absolute end-5 top-5 -z-10 h-[74px] w-[74px] sm:end-16 sm:top-10 sm:h-[150px] sm:w-[150px]">
            <path d="M84 96A48 48 0 1 1 72 18a38 38 0 1 0 12 78z" fill="#F3E2B8" />
          </svg>

          <div className="flex flex-col gap-1.5">
            <div className="flex max-w-[250px] flex-wrap gap-1.5 sm:max-w-none sm:gap-2">
              {live && <span className="rounded-full bg-gold px-3 py-1 text-xs font-bold text-gold-ink">● {t("الليلة دي، بتنزل أول بأول")}</span>}
              {last10 && <span className={chip}>{t("العشر الأواخر")}</span>}
              {last10 && night % 2 === 1 && <span className={chip}>{t("ليلة وتر")}</span>}
            </div>
            <h1 className="mt-2 font-ruqaa text-[54px] leading-[1.15] sm:text-[88px] sm:leading-[1.1]">
              <span className="text-gold-soft">{t("ليلة {n}", { n: ar(night) })}</span>
              <br className="sm:hidden" /> <span className="text-[#F4EEE1]">{t("رمضان")}</span>
            </h1>

            {showNext && nextUp && (
              <div className="mt-4 flex max-w-[520px] items-center justify-between gap-3 rounded-2xl border border-gold-soft/30 bg-ink/50 py-2.5 pe-2.5 ps-4 text-sm sm:text-[15px]">
                <span className="flex items-center gap-2.5">
                  <ClockIcon className="h-[18px] w-[18px] shrink-0 text-gold-soft" />
                  <span>
                    <b className="text-[#F3E2B8]">
                      {t("ليلة {n}", { n: ar(nextUp.night) })} · {t(IMAMATE_PRAYER_LABELS[nextUp.prayer])}
                    </b>{" "}
                    {t("بعد {time}", { time: until(nextUp.startsAt) })}
                  </span>
                </span>
                <NotificationsButton label={t("ذكّرني")} className="shrink-0" />
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2 sm:mt-6 sm:flex-row sm:flex-wrap sm:gap-3">
              <button
                type="button"
                onClick={playAll}
                disabled={!queue.length}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-gold px-6 font-semibold text-gold-ink shadow-glow transition-colors hover:bg-gold-soft disabled:cursor-default disabled:opacity-60 disabled:shadow-none"
              >
                {playingHere && p.isPlaying ? <PauseIcon className="h-[18px] w-[18px]" /> : <PlayIcon className="h-[18px] w-[18px]" />}
                {queue.length
                  ? `${t(queue.length > 1 ? "شغّل الليلة كلها" : "شغّل الليلة")}${total ? ` · ${formatDuration(total)}` : ""}`
                  : t(items.some((it) => pendingOf(it) === "soon" || pendingOf(it) === "upcoming") ? "لسه ما نزلش" : "التسجيل غير متاح")}
              </button>
              <button
                type="button"
                onClick={share}
                className="hidden min-h-[52px] items-center justify-center gap-2 rounded-full border border-gold-soft/35 px-6 font-semibold text-text hover:bg-fg/5 sm:flex"
              >
                {copied ? t("تم نسخ الرابط") : t("شارك الليلة")}
              </button>
            </div>
          </div>

          {/* ليلة قبل / بعد */}
          <div className="mt-2 grid grid-cols-2 gap-2 lg:mt-0 lg:flex lg:gap-2.5">
            <NightNav night={prev} year={year} label={t("→ الليلة اللي قبلها")} align="start" />
            <NightNav night={next} year={year} label={t("الليلة اللي بعدها ←")} align="end" />
          </div>
          <button type="button" onClick={share} className="mt-2 min-h-11 w-full rounded-full border border-gold-soft/35 text-sm font-semibold sm:hidden">
            {copied ? t("تم نسخ الرابط") : t("شارك الليلة")}
          </button>
        </div>
      </section>

      {/* الليلة بالترتيب + جنبها السور والختمة */}
      <section className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex flex-col gap-3 sm:gap-5">
          <h2 className="heading-4 sm:heading-3">{t("الليلة بالترتيب")}</h2>
          <ol className="flex flex-col">
            {items.map((it, i) => {
              const state = pendingOf(it);
              const r = it.recording;
              const playable = !!r && isPlayable(r);
              const isCurrent = !!r && p.current?.id === r.id;
              const idx = r ? queue.findIndex((q) => q.id === r.id) : -1;
              const sub = [
                it.part ? t("{n} ركعات", { n: ar(NIGHT_PART_RAKAT[it.part]) }) : null,
                it.prayer && r ? recSubtitle(r) : null,
                state === "upcoming" && it.startsAt ? t("بعد {time}", { time: until(it.startsAt) }) : null,
                state === "soon" ? t("هينزل بعد الصلاة") : null,
                state === "missing" ? t("التسجيل غير متاح") : null,
              ].filter(Boolean);
              return (
                <li key={r?.id ?? `${it.prayer}-${it.part}-${i}`} className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-2.5 sm:grid-cols-[28px_minmax(0,1fr)] sm:gap-x-4">
                  <div className="relative flex justify-center">
                    <span className="absolute inset-y-0 w-0.5 bg-line" />
                    <span
                      className={`relative mt-[30px] h-3 w-3 rounded-full sm:mt-8 sm:h-3.5 sm:w-3.5 ${
                        r ? "bg-gold shadow-[0_0_0_5px_rgb(var(--c-gold)/0.18)]" : "border-2 border-dashed border-gold bg-ink"
                      }`}
                    />
                  </div>
                  <div className="py-2 sm:py-2.5">
                    <div
                      className={`flex items-center gap-3 rounded-[18px] p-3 sm:gap-4 sm:rounded-[20px] sm:p-4 ${
                        r
                          ? "border border-gold-soft/45 bg-[linear-gradient(135deg,rgb(var(--c-gold)/0.14),rgb(21_33_28/0.9))]"
                          : "border border-dashed border-gold-soft/35 bg-surface/40"
                      }`}
                    >
                      {playable ? (
                        <button
                          type="button"
                          onClick={() => (isCurrent ? p.toggle() : p.playQueue(queue, Math.max(0, idx)))}
                          aria-label={isCurrent && p.isPlaying ? t("إيقاف") : t("تشغيل")}
                          className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-gold text-gold-ink sm:h-12 sm:w-12"
                        >
                          {isCurrent && p.isPlaying ? <PauseIcon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" /> : <PlayIcon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />}
                        </button>
                      ) : (
                        <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-gold/10 text-gold-soft sm:h-12 sm:w-12">
                          <ClockIcon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                        </span>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        {r ? (
                          <Link href={`/${r.category}/${encodeURIComponent(r.id)}`} className="text-[15px] font-semibold leading-[22px] hover:text-gold-soft sm:text-[17px] sm:leading-[26px]">
                            {itemTitle(it)}
                          </Link>
                        ) : (
                          <b className="text-[15px] font-semibold leading-[22px] sm:text-[17px] sm:leading-[26px]">{itemTitle(it)}</b>
                        )}
                        {sub.length > 0 && <span className="text-[13px] leading-5 text-muted sm:text-sm">{sub.join(" · ")}</span>}
                      </div>
                      {r?.durationSec ? <span className="shrink-0 text-xs tabular-nums text-muted sm:text-[13px]">{formatDuration(r.durationSec)}</span> : null}
                      {state === "soon" && <span className="shrink-0 rounded-full border border-gold-soft/40 px-2 py-0.5 text-[11px] font-semibold text-gold-soft">{t("قريباً")}</span>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          {items.some((it) => it.part) && <p className="text-sm text-muted">{t("باقي الليلة صلّاها أئمة آخرون")}</p>}
        </div>

        {(surahs.length > 0 || ramadan) && (
          <aside className="flex flex-col gap-4 lg:sticky lg:top-28">
            {surahs.length > 0 && (
              <div className="flex flex-col gap-3.5 rounded-3xl border border-line bg-surface p-5">
                <span className="text-xs font-semibold text-gold">{t("سور الليلة")}</span>
                <div className="flex flex-wrap gap-2">
                  {surahs.map((s) => (
                    <Link key={s.n} href={`/surah/${s.n}`} className="rounded-[14px] border border-line bg-ink px-3.5 py-2 text-sm font-semibold hover:border-gold/50">
                      {en ? `Surah ${s.n}` : s.name}
                    </Link>
                  ))}
                </div>
                <p className="text-xs leading-[18px] text-muted">{t("دوس على السورة تشوف كل مرة الشيخ قرأها.")}</p>
              </div>
            )}
            {ramadan && (
              <KhatmaRingCard />
            )}
          </aside>
        )}
      </section>

      {clips.length > 0 && (
        <section className="flex flex-col gap-3 sm:gap-5">
          <div className="flex items-end justify-between gap-3">
            <h2 className="heading-4 sm:heading-3">{t("مقاطع الليلة")}</h2>
            <Link href="/clips" className="text-sm font-semibold text-gold-soft">
              {t("الكل")} ›
            </Link>
          </div>
          <div className="-mx-4 flex gap-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-4 sm:px-0">
            {clips.map((c) => (
              <Link key={c.id} href={`/clips?c=${c.id}&ramadan=${year}`} className="flex w-[136px] shrink-0 flex-col gap-2 sm:w-auto">
                <span className="relative block aspect-[9/16] overflow-hidden rounded-[18px] border border-line bg-raised sm:rounded-[20px]">
                  {c.poster && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.poster} alt="" loading="lazy" className="h-full w-full object-cover" />
                  )}
                  <span className="absolute bottom-2.5 start-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-gold text-gold-ink sm:h-9 sm:w-9">
                    <PlayIcon className="h-3.5 w-3.5" />
                  </span>
                </span>
                <span className="line-clamp-2 text-[13px] font-medium sm:text-sm">{c.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* كل ليالي السنة */}
      <section className="flex flex-col gap-3 sm:gap-4">
        <h2 className="heading-4 sm:heading-3">{t("ليالي رمضان {y}", { y: ar(year) })}</h2>
        <ol className="grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-[repeat(15,minmax(0,1fr))]">
          {shown.map((c) => {
            const cur = c.night === night;
            const cls = `grid h-11 place-items-center rounded-xl text-[15px] font-semibold ${
              cur
                ? "border-2 border-gold-soft bg-ink text-gold-soft"
                : c.state === "has"
                  ? "bg-[#2C4A3E] text-text hover:bg-[#355A4B]"
                  : c.state === "sched"
                    ? "border border-dashed border-line-strong text-muted hover:text-text"
                    : "text-muted/40"
            }`;
            return (
              <li key={c.night}>
                {c.state === "none" ? (
                  <span className={cls}>{ar(c.night)}</span>
                ) : (
                  <Link href={`/nights/${year}/${c.night}`} aria-current={cur ? "page" : undefined} className={cls}>
                    {ar(c.night)}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

function NightNav({ night, year, label, align }: { night: number | null; year: number; label: string; align: "start" | "end" }) {
  const { t, toArabicDigits: ar } = useL();
  const cls = `flex min-w-[120px] flex-col gap-0.5 rounded-2xl border border-gold-soft/20 bg-ink/45 px-4 py-2.5 ${align === "end" ? "items-end" : "items-start"}`;
  const inner = (
    <>
      <span className="text-[11px] font-semibold text-gold sm:text-xs">{label}</span>
      <span className="text-[15px] font-semibold sm:text-base">{night ? t("ليلة {n}", { n: ar(night) }) : t("لسه")}</span>
    </>
  );
  return night ? (
    <Link href={`/nights/${year}/${night}`} className={`${cls} hover:border-gold-soft/50`}>
      {inner}
    </Link>
  ) : (
    <span className={`${cls} opacity-50`}>{inner}</span>
  );
}

/**
 * كارت «ختمتك» جنب الليلة: دايرة بنسبة ختمة الزائر الحقيقية (من خطة الورد على جهازه).
 * من غير خطة: دعوة يبدأ ختمة رمضان من الرئيسية.
 */
function KhatmaRingCard() {
  const { t, toArabicDigits } = useL();
  const w = useWird();
  const days = w.plan?.days ?? 30;
  const done = w.plan ? w.doneCount : 0;
  const pct = w.plan ? Math.min(100, Math.round((done / days) * 100)) : 0;
  const r = 21;
  const c = 2 * Math.PI * r;
  return (
    <Link href="/#khatma" className="flex items-center gap-3.5 rounded-3xl border border-gold-soft/30 bg-[linear-gradient(160deg,#1E4A3C,#0F241D)] p-5">
      <span className="relative grid h-14 w-14 shrink-0 place-items-center">
        <svg viewBox="0 0 50 50" aria-hidden className="absolute inset-0 h-full w-full -rotate-90">
          <circle cx="25" cy="25" r={r} fill="none" stroke="currentColor" strokeWidth="4" className="text-fg/10" />
          <circle cx="25" cy="25" r={r} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" className="text-gold-soft" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
        </svg>
        <span className="text-[13px] font-bold tabular-nums text-gold-soft">{w.ready ? `${toArabicDigits(pct)}٪` : ""}</span>
      </span>
      <span className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-gold">{t("ختمتك")}</span>
        <b className="text-[15px] font-semibold">
          {!w.ready ? "\u00a0" : !w.plan ? t("ابدأ ختمة رمضان") : w.finished ? t("ختمت القرآن، تقبّل الله منك") : w.plan.ramadan ? t("فاضل {n} جزء", { n: toArabicDigits(days - done) }) : t("فاضل {n} يوم في خطتك", { n: toArabicDigits(days - done) })}
        </b>
      </span>
    </Link>
  );
}
