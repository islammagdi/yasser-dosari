"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { Recording } from "@/types";
import type { SurahInfo } from "@/lib/api/quranText";
import { JUZ_STARTS, juzOf, readHref } from "@/lib/quranParts";
import { AYAH_COUNTS } from "@/lib/wirdJuz";
import { useReading } from "@/lib/useReading";
import { useWird } from "@/lib/useWird";
import { usePlayer } from "./PlayerProvider";
import { KhatmaInvite, KhatmaProgress, STAR, useWirdListen } from "./HomeMobile";
import { WirdCard } from "./WirdCard";
import { MushafSearch } from "./MushafSearch";

type Tab = "surahs" | "juz";

/**
 * تاب المصحف على الموبايل (زي التصميم): كمّل قراءة، كارت الورد (أو دعوة الختمة لو مفيش خطة)،
 * والسور أو الأجزاء بزرار سماع لكل سورة.
 */
export function MushafIndexMobile({ surahs, items }: { surahs: SurahInfo[]; items: Recording[] }) {
  const { t } = useL();
  const [tab, setTab] = useState<Tab>("surahs");
  const [searching, setSearching] = useState(false);
  const close = useCallback(() => setSearching(false), []);
  const w = useWird();

  if (searching) return <MushafSearch surahs={surahs} onClose={close} />;

  return (
    <div className="flex flex-col pb-4">
      <header className="flex items-center justify-between px-4 pb-2 pt-4">
        <h1 className="text-2xl font-bold leading-8">{t("المصحف")}</h1>
        <button
          type="button"
          onClick={() => setSearching((v) => !v)}
          aria-label={searching ? t("إغلاق البحث") : t("ابحث في المصحف")}
          aria-expanded={searching}
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface"
        >
          {searching ? (
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          ) : (
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          )}
        </button>
      </header>

      {searching ? null : (
        <main className="flex flex-col gap-3.5 px-4 pt-1.5">
          <ContinueReading surahs={surahs} />
          {!w.ready ? null : !w.plan ? (
            <KhatmaInvite title={t("اقرأ ختمة على مهلك")} className="" />
          ) : w.upcoming || w.finished || !w.portion ? (
            <WirdCard items={items} />
          ) : (
            <MushafWird items={items} />
          )}

          <div role="tablist" aria-label={t("طريقة العرض")} className="grid grid-cols-2 rounded-[14px] border border-line bg-surface p-1">
            {(["surahs", "juz"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`h-[38px] rounded-[10px] text-[13px] ${tab === k ? "bg-accent font-bold text-[#fff] dark:text-accent-ink" : "font-semibold"}`}
              >
                {k === "surahs" ? t("السور") : t("الأجزاء")}
              </button>
            ))}
          </div>

          {tab === "surahs" ? <SurahRows surahs={surahs} items={items} /> : <JuzRows />}
        </main>
      )}
    </div>
  );
}

function StarNum({ n }: { n: number }) {
  const { toArabicDigits } = useL();
  return (
    <span className="relative grid h-[34px] w-[34px] flex-none place-items-center">
      <svg aria-hidden viewBox="0 0 24 24" className="absolute inset-0 h-full w-full text-gold">
        <path d={STAR} fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" strokeOpacity=".75" />
      </svg>
      <span className="relative text-[11px] font-bold text-gold-soft">{toArabicDigits(n)}</span>
    </span>
  );
}

const ayahsOf = (s: SurahInfo) => s.ayahs || AYAH_COUNTS[s.n - 1] || 0;

/** «كمّل من حيث وقفت»: آخر آية وصلها الزائر وهو بيقرا، وإلا العلامة، وإلا آخر سورة. والدايرة = لحد فين في السورة */
function ContinueReading({ surahs }: { surahs: SurahInfo[] }) {
  const { t, toArabicDigits, surahTitle } = useL();
  const { ready, last, lastAt, bookmark } = useReading();
  if (!ready || (!lastAt && !bookmark && !last)) return null;
  const spot = lastAt ?? bookmark;
  const surah = spot?.surah ?? last!;
  const ayah = spot && spot.surah === surah ? spot.ayah : 1;
  const info = surahs.find((s) => s.n === surah);
  const total = info ? ayahsOf(info) : AYAH_COUNTS[surah - 1];
  const frac = spot && total ? Math.min(1, ayah / total) : 0;
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <Link
      href={readHref(surah, ayah)}
      className="relative flex items-center gap-3.5 overflow-hidden rounded-3xl bg-[linear-gradient(160deg,#1E4A3C_0%,#143529_55%,#0F2A21_100%)] p-4 text-[#F4EEE1] shadow-[0_22px_44px_-26px_rgba(15,42,33,.8)]"
    >
      <svg aria-hidden viewBox="0 0 80 80" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full opacity-[0.08]">
        <g fill="none" stroke="#E7CD94" strokeWidth=".5">
          <path d="M20 20h40v40H20z" />
          <path d="M40 11.7 68.3 40 40 68.3 11.7 40z" />
        </g>
      </svg>
      <span className="relative flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[11px] font-semibold leading-[15px] text-[#E7CD94]">{lastAt ? t("كمّل من حيث وقفت") : bookmark ? t("كمّل قراءة") : t("آخر سورة قرأتها")}</span>
        <span className="truncate text-[34px] leading-[1.2] rtl:font-ruqaa ltr:text-[26px] ltr:font-bold">{surahTitle(surah)}</span>
        <span className="text-xs leading-4 text-[#F4EEE1]/75">
          {spot ? `${t("الآية")} ${toArabicDigits(ayah)} · ` : ""}
          {t("الجزء")} {toArabicDigits(juzOf(surah, ayah))}
        </span>
      </span>
      <span className="relative grid h-14 w-14 flex-none place-items-center">
        <svg aria-hidden viewBox="0 0 56 56" className="absolute inset-0 h-full w-full -rotate-90">
          <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(244,238,225,.18)" strokeWidth="3" />
          {frac > 0 && <circle cx="28" cy="28" r={r} fill="none" stroke="#E7CD94" strokeWidth="3" strokeLinecap="round" strokeDasharray={c.toFixed(1)} strokeDashoffset={(c * (1 - frac)).toFixed(1)} />}
        </svg>
        <BookIcon className="relative h-[22px] w-[22px] text-[#E7CD94]" />
      </span>
    </Link>
  );
}

function BookIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z" />
      <path d="M12 6.5v13" />
    </svg>
  );
}

function HeadphonesIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
      <rect x="3" y="14" width="4" height="7" rx="1.5" />
      <rect x="17" y="14" width="4" height="7" rx="1.5" />
    </svg>
  );
}

/** كارت الورد بشكل تاب المصحف: أول آية في النصيب، وكمّل القراءة / اسمعه، وختمتك */
function MushafWird({ items }: { items: Recording[] }) {
  const l = useL();
  const { t, toArabicDigits, portionLabel, portionRange } = l;
  const w = useWird();
  const { listen, loading } = useWirdListen(items, w.portion);
  const seg = w.portion?.segments[0];
  const first = useFirstAyah(seg?.surah, seg?.from);
  // كل مكوّن ليه نسخة من useWird، فأول رسمة بتبقى قبل ما الخطة تتقري
  if (!w.portion || !w.plan) return null;
  const portion = w.portion;
  const plan = w.plan;

  return (
    <section aria-label={t("وردك النهارده")} className="relative flex flex-col gap-3.5 overflow-hidden rounded-3xl border border-line bg-surface bg-[linear-gradient(200deg,rgba(205,170,98,.16),transparent_60%)] p-4">
      <svg aria-hidden viewBox="0 0 24 24" className="absolute -top-[34px] h-[140px] w-[140px] text-gold opacity-[0.07] ltr:-right-[30px] rtl:-left-[30px]">
        <path d={STAR} fill="none" stroke="currentColor" strokeWidth=".8" />
      </svg>
      <div className="relative flex items-center gap-3">
        <span className="relative grid h-[58px] w-[58px] flex-none place-items-center">
          <svg aria-hidden viewBox="0 0 24 24" className="absolute inset-0 h-full w-full text-gold">
            <path d={STAR} fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
          <b className="relative text-[19px] text-gold-soft">{toArabicDigits(portion.index + 1)}</b>
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[11px] font-semibold leading-[15px] text-gold">{w.doneToday && w.behind === 0 ? t("أتممت ورد اليوم") : t("وردك النهارده")}</span>
          <b className="truncate text-lg leading-[25px]">{portionLabel(portion)}</b>
          <span className="truncate text-xs leading-4 text-muted">{portionRange(portion)}</span>
        </span>
      </div>

      {first && (
        <p dir="rtl" lang="ar" className="relative line-clamp-2 rounded-2xl border border-line bg-raised px-3.5 py-3 text-center font-quran text-[19px] leading-[1.9]">
          {first}
        </p>
      )}

      <div className="relative grid grid-cols-[1.4fr_1fr] gap-2">
        <Link
          href={seg ? readHref(seg.surah, seg.from) : "/quran"}
          className="flex h-[46px] items-center justify-center gap-2 rounded-full bg-accent text-sm font-bold text-[#fff] dark:text-accent-ink"
        >
          <BookIcon className="h-[18px] w-[18px]" />
          {t("كمّل القراءة")}
        </Link>
        <button
          type="button"
          onClick={listen}
          disabled={loading || !items.length}
          className="flex h-[46px] items-center justify-center gap-2 rounded-full border border-line-strong text-sm font-semibold disabled:opacity-60"
        >
          <HeadphonesIcon className="h-[18px] w-[18px]" />
          {loading ? t("جارٍ التحميل…") : t("اسمعه")}
        </button>
      </div>

      <KhatmaProgress days={plan.days} done={w.doneCount} index={portion.index} className="relative pt-3" />
    </section>
  );
}

/** نص أول آية في ورد النهارده (من نفس الـ API بتاع وضع الاستماع، ومتخزّن على الـ CDN) */
function useFirstAyah(surah?: number, ayah?: number) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!surah || !ayah) return;
    let alive = true;
    fetch(`/api/ayahs/${surah}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ayahs?: { n: number; text: string }[] } | null) => {
        const a = d?.ayahs?.find((x) => x.n === ayah) ?? d?.ayahs?.[ayah - 1];
        if (alive && a?.text) setText(a.text);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [surah, ayah]);
  return text;
}

/** السور: رقم في نجمة، الاسم، مكية/مدنية وعدد الآيات، وزرار سماع (المرتل أو النسخة اللي الزائر اختارها) */
function SurahRows({ surahs, items }: { surahs: SurahInfo[]; items: Recording[] }) {
  const { t, toArabicDigits, surahName, en } = useL();
  const p = usePlayer();
  const { bySurah } = useWirdListen(items, null);
  const playingSurah = p.current?.category === "mushaf" ? p.current.surah : undefined;

  return (
    <ol className="flex flex-col">
      {surahs.map((s) => {
        const rec = bySurah.get(s.n);
        const cur = playingSurah === s.n;
        const n = ayahsOf(s);
        return (
          <li key={s.n} className="flex h-[60px] items-center gap-3 border-b border-line">
            <Link href={`/quran/${s.n}`} className="flex min-w-0 flex-1 items-center gap-3 self-stretch">
              <StarNum n={s.n} />
              <span className="flex min-w-0 flex-col">
                <b className="truncate text-[15px] font-semibold leading-[21px]">
                  {en ? surahName(s.n) : s.name}
                  {en && (
                    <span lang="ar" className="ms-1.5 text-xs font-normal text-muted">
                      {s.name}
                    </span>
                  )}
                </b>
                {n > 0 && (
                  <span className="text-xs leading-4 text-muted">
                    {s.type ? `${t(s.type)} · ` : ""}
                    {toArabicDigits(n)} {en ? (n === 1 ? "verse" : "verses") : n >= 3 && n <= 10 ? t("آيات") : t("آية")}
                  </span>
                )}
              </span>
            </Link>
            {rec && (
              <button
                type="button"
                onClick={() => (cur ? p.toggle() : p.playQueue([rec], 0))}
                aria-label={`${t("اسمع")} ${t("سورة")} ${en ? surahName(s.n) : s.name}`}
                aria-pressed={cur && p.isPlaying}
                className={`grid h-10 w-10 flex-none place-items-center rounded-full border border-line ${cur ? "border-accent bg-accent text-[#fff] dark:text-accent-ink" : ""}`}
              >
                <HeadphonesIcon className="h-[18px] w-[18px]" />
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function JuzRows() {
  const { t, toArabicDigits, surahName } = useL();
  const rows = useMemo(() => JUZ_STARTS.map(([s, a], i) => ({ s, a, i })), []);
  return (
    <ol className="flex flex-col">
      {rows.map(({ s, a, i }) => (
        <li key={i}>
          <Link href={readHref(s, a)} className="flex h-[60px] items-center gap-3 border-b border-line">
            <StarNum n={i + 1} />
            <span className="flex min-w-0 flex-col">
              <b className="text-[15px] font-semibold leading-[21px]">
                {t("الجزء")} {toArabicDigits(i + 1)}
              </b>
              <span className="truncate text-xs leading-4 text-muted">
                {t("من سورة")} {surahName(s)}
                {a > 1 ? t("، الآية {n}", { n: toArabicDigits(a) }) : ""}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
