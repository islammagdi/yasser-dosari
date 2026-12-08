"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useL } from "@/lib/i18n/client";
import type { Recording } from "@/types";
import { getCategory } from "@/lib/categories";
import { useFavorites } from "@/lib/useFavorites";
import { usePlayer } from "./PlayerProvider";
import { CATEGORY_TONES } from "./libraryTones";
import { coverWords } from "./TextCover";
import { PauseIcon, PlayIcon } from "./icons";
import { useRadioLive } from "@/lib/useRadioLive";
import { disableRadioMorning, enableRadioMorning, radioMorningTime, type PushState } from "@/lib/push/client";

/** عدد المستمعين بيظهر من ٣ وطالع (أقل من كده الرقم بيبان فاضي أكتر ما بيشجّع) */
const SHOW_TOTAL_FROM = 3;
type Live = ReturnType<typeof useRadioLive>;

/** قنوات الإذاعة: كل التلاوات، والأقسام، وقنوات حسب الوقت (الفجر والعشر الأواخر) */
interface Channel {
  key: string;
  word: string;
  /** الكلمة الكبيرة على الكارت بالإنجليزي (قصيرة عشان متتقصّش) */
  wordEn?: string;
  label: string;
  hint: string;
  tone: string;
  match: (r: Recording) => boolean;
}

const CHANNELS: Channel[] = [
  { key: "all", word: "", label: "كل التلاوات", hint: "خليط من كل القنوات", tone: "", match: () => true },
  { key: "fard", wordEn: "Fard", word: "الفروض", label: "الفروض", hint: "من صلوات المسجد الحرام", tone: CATEGORY_TONES.fard, match: (r) => r.category === "fard" },
  { key: "fajr", wordEn: "Fajr", word: "الفجر", label: "صلاة الفجر", hint: "أنسب حاجة الصبح", tone: "from-[#3A2A4A] to-[#1D1426]", match: (r) => r.category === "fard" && r.prayer === "fajr" },
  { key: "taraweeh", wordEn: "Taraweeh", word: "التراويح", label: "التراويح", hint: "ليالي رمضان كلها", tone: CATEGORY_TONES.taraweeh, match: (r) => r.category === "taraweeh" },
  { key: "last10", wordEn: "Last 10", word: "العشر", label: "العشر الأواخر", hint: "من ليلة ٢١ لـ ٣٠", tone: CATEGORY_TONES.lectures, match: (r) => r.category === "taraweeh" && (r.night ?? 0) >= 21 },
  { key: "rare", wordEn: "Rare", word: "نوادر", label: "النوادر", hint: "تلاوات قديمة ونادرة", tone: CATEGORY_TONES.rare, match: (r) => r.category === "rare" },
  { key: "mushaf", wordEn: "Mushaf", word: "المصحف", label: "المصحف كامل", hint: "سورة ورا سورة", tone: CATEGORY_TONES.mushaf, match: (r) => r.category === "mushaf" },
];
const MIXED = "bg-[conic-gradient(from_200deg,#1E4A3C,#2B2F5C,#5A1F33,#5C4416,#1E4A3C)]";
const PATTERN = (
  <svg aria-hidden viewBox="0 0 80 80" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full">
    <g fill="none" stroke="#E7CD94" strokeWidth=".5">
      <path d="M20 20h40v40H20z" />
      <path d="M40 11.7 68.3 40 40 68.3 11.7 40z" />
    </g>
  </svg>
);

type Ch = Channel & { items: Recording[] };

/**
 * الإذاعة على الموبايل (تاب لوحدها): القنوات، ولما تشتغل شاشة «على الهواء».
 * التشغيل نفسه في PlayerProvider (startRadio)، فبتكمّل وانت بتتنقّل في الموقع.
 */
export function RadioMobile({ pool }: { pool: Recording[] }) {
  const p = usePlayer();
  const channels = useMemo<Ch[]>(() => CHANNELS.map((c) => ({ ...c, items: pool.filter(c.match) })).filter((c) => c.items.length > 0), [pool]);
  const [sheet, setSheet] = useState<"channels" | "sleep" | null>(null);

  // جاي من «اسمع الإذاعة» (/radio?play=1): تشتغل على طول
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current || !channels[0]) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("play") !== "1") return;
    autoStarted.current = true;
    url.searchParams.delete("play");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    if (!p.radio) p.startRadio(channels[0].items, channels[0].key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channels]);

  const start = (c: Ch) => (p.radio === c.key ? p.toggle() : p.startRadio(c.items, c.key));
  const live = useRadioLive();
  const active = p.radio ? channels.find((c) => c.key === p.radio) : undefined;

  return (
    <div className="-mx-4 -mt-6">
      {active && p.current ? <OnAir ch={active} openSheet={setSheet} live={live} /> : <ChannelsView channels={channels} start={start} openSleep={() => setSheet("sleep")} live={live} />}
      {sheet === "channels" && <ChannelSheet channels={channels} live={live} onPick={(c) => (p.radio !== c.key && p.startRadio(c.items, c.key), setSheet(null))} onClose={() => setSheet(null)} />}
      {sheet === "sleep" && <SleepSheet onClose={() => setSheet(null)} onStart={() => !p.radio && channels[0] && p.startRadio(channels[0].items, channels[0].key)} />}
    </div>
  );
}

function LivePill({ label }: { label: string }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-[#E5484D] px-2.5 text-[11px] font-bold text-white">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_0_3px_rgba(255,255,255,.3)]" />
      {label}
    </span>
  );
}

/** دواير زي موجات البث حوالين حاجة في النص */
function Rings({ size, children, live }: { size: number; children: React.ReactNode; live?: boolean }) {
  return (
    <span className="relative grid flex-none place-items-center" style={{ width: size, height: size }}>
      {[
        [1, 0.1],
        [0.8, 0.16],
        [0.6, 0.24],
      ].map(([s, o], i) => (
        <span
          key={i}
          aria-hidden
          className={`absolute rounded-full border ${live ? "animate-[fab-wave_3.6s_ease-out_infinite] motion-reduce:animate-none" : ""}`}
          style={{ width: size * s, height: size * s, borderColor: `rgba(231,205,148,${o})`, animationDelay: `${i * 1.2}s` }}
        />
      ))}
      {children}
    </span>
  );
}

function ChannelsView({ channels, start, openSleep, live }: { channels: Ch[]; start: (c: Ch) => void; openSleep: () => void; live: Live }) {
  const { t, recitationsLabel, en, toArabicDigits } = useL();
  const total = live && live.total >= SHOW_TOTAL_FROM ? live.total : 0;
  const all = channels.find((c) => c.key === "all");
  const rest = channels.filter((c) => c.key !== "all");
  const count = recitationsLabel;

  return (
    <div className="flex flex-col pb-4">
      <header className="flex items-center justify-between px-4 pb-1.5 pt-4">
        <h1 className="text-2xl font-bold leading-8">{t("الإذاعة")}</h1>
        {total > 0 && (
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs text-muted" title={t("بيسمعوا دلوقتي")}>
            <UsersIcon className="h-4 w-4" />
            <b className="text-text">{toArabicDigits(total)}</b>
          </span>
        )}
      </header>
      <main className="flex flex-col gap-[22px] px-4 pt-2">
        {all && (
          <section className="relative flex flex-col items-center gap-4 overflow-hidden rounded-[30px] bg-[radial-gradient(120%_70%_at_50%_0%,#2C6A55_0%,#1A4337_45%,#0F2A21_100%)] px-[18px] pb-5 pt-[22px] text-center text-[#F4EEE1] shadow-[0_26px_50px_-30px_rgba(15,42,33,.9)]">
            <span className="opacity-[0.07]">{PATTERN}</span>
            <span className="relative flex items-center justify-between self-stretch">
              <LivePill label={t("على الهواء ٢٤ ساعة")} />
              <span className="text-[11px] text-[#F4EEE1]/70">{t("كل التلاوات")}</span>
            </span>
            <Rings size={190}>
              <button
                type="button"
                onClick={() => start(all)}
                aria-label={t("شغّل الإذاعة")}
                className="relative grid h-24 w-24 place-items-center rounded-full bg-[#E7CD94] text-[#2A1E08] shadow-[0_0_0_10px_rgba(231,205,148,.14),0_18px_40px_-10px_rgba(231,205,148,.6)] active:scale-95"
              >
                <PlayIcon className="h-9 w-9" />
              </button>
            </Rings>
            <span className="relative flex flex-col gap-1.5">
              <span className="text-[28px] leading-[1.25] rtl:font-ruqaa ltr:text-2xl ltr:font-bold">{t("إذاعة الشيخ ياسر الدوسري")}</span>
              <span className="text-[13px] leading-5 text-[#F4EEE1]/80">{t("من صلوات الحرم للتراويح للنوادر، تلاوة ورا تلاوة من غير ما تدوّر")}</span>
            </span>
            {total > 0 && <Listeners n={toArabicDigits(total)} />}
          </section>
        )}

        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[19px] font-bold leading-[26px]">{t("القنوات")}</h2>
            <span className="text-xs leading-4 text-muted">{t("اختار اللي يناسب وقتك")}</span>
          </div>
          {all && (
            <button type="button" onClick={() => start(all)} className="flex items-center gap-3 rounded-[20px] border border-line bg-surface p-3 text-start">
              <span className={`grid h-14 w-14 flex-none place-items-center rounded-2xl text-[#F4EEE1] ${MIXED}`}>
                <PlayIcon className="h-[18px] w-[18px]" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-[15px] leading-[21px]">{t("كل التلاوات")}</b>
                <span className="text-xs leading-4 text-muted">
                  {t("خليط من كل القنوات")} · {count(all.items.length)}
                </span>
              </span>
              {!!live?.counts.all && <LiveCount n={toArabicDigits(live.counts.all)} />}
            </button>
          )}
          <ul className="grid grid-cols-2 gap-2.5">
            {rest.map((c) => (
              <li key={c.key}>
                <button
                  type="button"
                  onClick={() => start(c)}
                  aria-label={`${t("شغّل قناة")} ${t(c.label)}`}
                  className={`relative flex h-[132px] w-full flex-col justify-between overflow-hidden rounded-[20px] bg-gradient-to-br p-3 text-start text-[#F4EEE1] shadow-float ${c.tone}`}
                >
                  <span className="opacity-[0.14]">{PATTERN}</span>
                  <span className="relative flex items-center justify-between">
                    {live?.counts[c.key] ? (
                      <span className="inline-flex items-center gap-[5px] text-[10px] leading-[13px] text-[#F4EEE1]/80" title={t("بيسمعوا دلوقتي")}>
                        <span aria-hidden className="h-[5px] w-[5px] rounded-full bg-[#E5484D]" />
                        {toArabicDigits(live.counts[c.key])}
                      </span>
                    ) : (
                      <span className="text-[10px] leading-[13px] text-[#F4EEE1]/80">{count(c.items.length)}</span>
                    )}
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-[#F4EEE1]/[0.14]">
                      <PlayIcon className="h-[13px] w-[13px]" />
                    </span>
                  </span>
                  <span className="relative flex flex-col">
                    <span className="truncate text-[30px] leading-[1.15] rtl:font-ruqaa ltr:text-xl ltr:font-bold">{en ? c.wordEn : c.word}</span>
                    <b className="text-xs leading-4 text-[#E7CD94]">{t(c.label)}</b>
                    <span className="truncate text-[10px] leading-[14px] text-[#F4EEE1]/70">{t(c.hint)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="overflow-hidden rounded-[20px] border border-line bg-surface">
        <MorningRow />
        <button type="button" onClick={openSleep} className="flex w-full items-center gap-3 border-t border-line p-3.5 text-start">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-ink text-gold">
            <MoonIcon className="h-5 w-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="text-sm leading-5">{t("قبل النوم")}</b>
            <span className="text-xs leading-4 text-muted">{t("شغّلها وهتقف لوحدها بعد المدة اللي تختارها")}</span>
          </span>
          <Chevron />
        </button>
        </section>
      </main>
    </div>
  );
}

function OnAir({ ch, openSheet, live }: { ch: Ch; openSheet: (s: "channels" | "sleep") => void; live: Live }) {
  const l = useL();
  const { t, recTitle, recSubtitle, formatDuration, en } = l;
  const p = usePlayer();
  const fav = useFavorites();
  const r = p.current!;
  const words = coverWords(r, l);
  const tone = CATEGORY_TONES[r.category] ?? CATEGORY_TONES.fard;
  const section = t(getCategory(r.category)?.title ?? "");
  const next = p.queue.slice(p.queueIndex + 1, p.queueIndex + 4);
  const progress = p.duration ? Math.min(1, p.currentTime / p.duration) : 0;
  const sleepLabel =
    p.sleep?.kind === "minutes"
      ? `${l.toArabicDigits(Math.max(1, Math.ceil((p.sleep.until - Date.now()) / 60_000)))} ${en ? "min" : "د"}`
      : p.sleep?.kind === "end"
        ? t("آخر التلاوة")
        : t("مؤقّت النوم");

  const share = async () => {
    const url = `${window.location.origin}${en ? "/en" : ""}/${r.category}/${r.id}`;
    const title = recTitle(r);
    try {
      if (navigator.share) await navigator.share({ title, text: title, url });
      else await navigator.clipboard.writeText(url);
    } catch {
      /* قفل قايمة المشاركة */
    }
  };

  const tool = "flex w-16 flex-none flex-col items-center gap-1 text-[11px]";
  const toolIcon = (on?: boolean) =>
    `grid h-12 w-12 place-items-center rounded-full border ${on ? "border-[#E7CD94]/50 bg-[#E7CD94]/[0.12] text-[#E7CD94]" : "border-[#F4EEE1]/[0.18] text-[#F4EEE1]/85"}`;

  return (
    <div className="relative min-h-[calc(100dvh-var(--tabbar))] overflow-hidden pb-8 text-[#F4EEE1]">
      <div aria-hidden className="fixed inset-0 -z-10 bg-[radial-gradient(100%_55%_at_50%_22%,#3A2A4A_0%,#1A1D24_55%,#0B1310_100%)]" />
      <header className="flex items-center justify-between px-4 pt-4">
        <button
          type="button"
          onClick={() => openSheet("channels")}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#F4EEE1]/[0.18] bg-[#F4EEE1]/[0.06] px-3 text-[13px] font-bold"
        >
          <RadioGlyph className="h-[18px] w-[18px]" />
          {t(ch.label)}
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        <LivePill label={t("على الهواء")} />
      </header>

      <main className="flex flex-col items-center gap-[18px] px-5 pt-[22px]" aria-live="polite">
        <Rings size={320} live={p.isPlaying}>
          <span
            className={`relative flex h-[250px] w-[250px] flex-col items-center justify-center overflow-hidden rounded-full bg-gradient-to-br shadow-[0_30px_60px_-24px_rgba(0,0,0,.8),0_0_0_8px_rgba(231,205,148,.08)] ${tone}`}
          >
            <span className="opacity-[0.18]">{PATTERN}</span>
            {r.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <>
                <span className="relative text-xs font-semibold text-[#E7CD94]">{words.sub}</span>
                <span className="relative max-w-[210px] truncate text-[64px] leading-[1.1] rtl:font-ruqaa ltr:text-5xl ltr:font-bold">{words.word}</span>
              </>
            )}
          </span>
        </Rings>

        <span className="flex flex-col items-center gap-1 text-center">
          <span className="text-[11px] font-semibold text-[#E7CD94]">{t("يُتلى الآن")}</span>
          <b className="line-clamp-2 text-xl leading-7">{recTitle(r)}</b>
          <span className="text-[13px] leading-[18px] text-[#F4EEE1]/70">{[recSubtitle(r), section].filter(Boolean).join(" · ")}</span>
        </span>

        <span className="flex flex-col gap-1.5 self-stretch">
          <Bars progress={progress} playing={p.isPlaying} />
          <span className="flex justify-between text-[11px] tabular-nums text-[#F4EEE1]/60">
            <span>{formatDuration(p.currentTime)}</span>
            {live && live.total >= SHOW_TOTAL_FROM && <Listeners n={l.toArabicDigits(live.total)} dots={false} />}
            <span>{p.duration ? formatDuration(p.duration) : ""}</span>
          </span>
        </span>

        <div className="flex items-center justify-between self-stretch px-1">
          <button type="button" onClick={() => openSheet("sleep")} className={`${tool} ${p.sleep ? "font-bold text-[#E7CD94]" : "text-[#F4EEE1]/80"}`}>
            <span className={toolIcon(!!p.sleep)}>
              <MoonIcon className="h-[22px] w-[22px]" />
            </span>
            {sleepLabel}
          </button>
          <button type="button" onClick={() => fav.toggle(r.id)} aria-pressed={fav.isFavorite(r.id)} className={`${tool} text-[#F4EEE1]/80`}>
            <span className={toolIcon(fav.isFavorite(r.id))}>
              <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill={fav.isFavorite(r.id) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                <path d="M12 20s-7-4.4-9-8.8C1.6 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.8 1.4-1.7 3-2.8 5-2.8 3.4 0 5.4 3.5 4 6.7C19 15.6 12 20 12 20Z" />
              </svg>
            </span>
            {fav.isFavorite(r.id) ? t("في المفضلة") : t("احفظها")}
          </button>
          <button
            type="button"
            onClick={p.toggle}
            aria-label={p.isPlaying ? t("إيقاف الإذاعة") : t("تشغيل الإذاعة")}
            className="grid h-20 w-20 flex-none place-items-center rounded-full bg-[#E7CD94] text-[#2A1E08] shadow-[0_18px_40px_-12px_rgba(231,205,148,.55)] active:scale-95"
          >
            {p.isLoading ? (
              <span aria-hidden className="h-8 w-8 animate-spin rounded-full border-[3px] border-current border-t-transparent" />
            ) : p.isPlaying ? (
              <PauseIcon className="h-[30px] w-[30px]" />
            ) : (
              <PlayIcon className="h-[30px] w-[30px]" />
            )}
          </button>
          <button type="button" onClick={share} className={`${tool} text-[#F4EEE1]/80`}>
            <span className={toolIcon()}>
              <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
                <path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" />
              </svg>
            </span>
            {t("شارك")}
          </button>
          <button type="button" onClick={p.next} className={`${tool} text-[#F4EEE1]/80`}>
            <span className={toolIcon()}>
              <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="rtl:-scale-x-100">
                <path d="M5 5.5v13l9.5-6.5z" fill="currentColor" />
                <path d="M18 5v14" />
              </svg>
            </span>
            {t("تلاوة تانية")}
          </button>
        </div>

        {next.length > 0 && (
          <section className="flex flex-col gap-0.5 self-stretch rounded-[20px] border border-[#F4EEE1]/[0.08] bg-[#F4EEE1]/[0.05] px-3.5 py-3">
            <span className="flex justify-between text-xs leading-4">
              <b>{t("الجاية في الإذاعة")}</b>
              <span className="text-[#F4EEE1]/55">{t("بتتغيّر كل مرة")}</span>
            </span>
            <ul>
              {next.map((n) => {
                const w = coverWords(n, l);
                return (
                  <li key={n.id} className="flex items-center gap-3 py-2">
                    <span className={`grid h-[46px] w-[46px] flex-none place-items-center overflow-hidden rounded-xl bg-gradient-to-br ${CATEGORY_TONES[n.category] ?? CATEGORY_TONES.fard}`}>
                      <span className="truncate px-1 text-sm rtl:font-ruqaa ltr:text-xs ltr:font-bold">{w.word}</span>
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <b className="truncate text-[13px] font-semibold leading-[18px]">{recTitle(n)}</b>
                      <span className="truncate text-[11px] leading-[15px] text-[#F4EEE1]/60">
                        {[recSubtitle(n), n.durationSec ? formatDuration(n.durationSec) : ""].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}

/** موجات الصوت: اللي اتسمع دهبي، وبتتحرك وهي شغّالة */
function Bars({ progress, playing }: { progress: number; playing: boolean }) {
  const n = 28;
  const heights = useMemo(() => Array.from({ length: n }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.45))), []);
  return (
    <span aria-hidden className="flex h-[34px] items-center gap-[3px]">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`flex-1 origin-center rounded-sm ${i / n < progress ? "bg-[#E7CD94]" : "bg-[#F4EEE1]/[0.28]"} ${playing ? "animate-[eq_0.9s_ease-in-out_infinite_alternate] motion-reduce:animate-none" : ""}`}
          style={{ height: Math.max(4, h * 34), animationDelay: `${(i % 7) * 0.11}s` }}
        />
      ))}
    </span>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const { t } = useL();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={t("إغلاق")} onClick={onClose} className="absolute inset-0 bg-black/55" />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col gap-3 overflow-y-auto rounded-t-[26px] border-t border-line bg-surface px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2.5 text-text">
        <span aria-hidden className="mx-auto h-1 w-10 flex-none rounded-full bg-line-strong" />
        {children}
      </div>
    </div>,
    document.body,
  );
}

function ChannelSheet({ channels, live, onPick, onClose }: { channels: Ch[]; live: Live; onPick: (c: Ch) => void; onClose: () => void }) {
  const { t, toArabicDigits } = useL();
  const p = usePlayer();
  return (
    <Sheet title={t("غيّر القناة")} onClose={onClose}>
      <b className="text-[17px] leading-6">{t("غيّر القناة")}</b>
      <ul role="radiogroup" aria-label={t("غيّر القناة")}>
        {channels.map((c) => {
          const on = p.radio === c.key;
          return (
            <li key={c.key} className="border-b border-line">
              <button type="button" role="radio" aria-checked={on} onClick={() => onPick(c)} className="flex h-16 w-full items-center gap-3 px-1 text-start">
                <span className={`h-11 w-11 flex-none rounded-xl ${c.key === "all" ? MIXED : `bg-gradient-to-br ${c.tone}`}`} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className={`text-sm leading-5 ${on ? "text-gold-soft" : "font-semibold"}`}>{t(c.label)}</b>
                  <span className="truncate text-xs leading-4 text-muted">{t(c.hint)}</span>
                </span>
                {!!live?.counts[c.key] && <LiveCount n={toArabicDigits(live.counts[c.key])} />}
                {on ? (
                  <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-accent text-[#fff] dark:text-accent-ink">
                    <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <path d="m5 12 5 5 9-10" />
                    </svg>
                  </span>
                ) : (
                  <span className="h-[22px] w-[22px] rounded-full border-[1.5px] border-line-strong" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

function SleepSheet({ onClose, onStart }: { onClose: () => void; onStart: () => void }) {
  const { t, toArabicDigits, en } = useL();
  const p = usePlayer();
  const opts: { v: number | "end"; label: string }[] = [
    { v: 15, label: en ? "15 min" : "١٥ د" },
    { v: 30, label: en ? "30 min" : "٣٠ د" },
    { v: 45, label: en ? "45 min" : "٤٥ د" },
    { v: 60, label: t("ساعة") },
    { v: "end", label: t("آخر التلاوة دي") },
  ];
  const chosen = p.sleep?.kind === "end" ? "end" : null;
  const at =
    p.sleep?.kind === "minutes"
      ? new Intl.DateTimeFormat(en ? "en" : "ar-EG", { hour: "numeric", minute: "2-digit" }).format(new Date(p.sleep.until))
      : null;
  return (
    <Sheet title={t("مؤقّت النوم")} onClose={onClose}>
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-ink text-gold">
          <MoonIcon className="h-[22px] w-[22px]" />
        </span>
        <span className="flex flex-1 flex-col">
          <b className="text-[17px] leading-6">{t("مؤقّت النوم")}</b>
          <span className="text-xs leading-4 text-muted">{t("الإذاعة هتوطّي صوتها شوية بشوية وتقف")}</span>
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {opts.map((o) => {
          const on = o.v === chosen;
          return (
            <button
              key={String(o.v)}
              type="button"
              aria-pressed={on}
              onClick={() => {
                p.setSleepTimer(o.v);
                onStart();
                onClose();
              }}
              className={`h-11 rounded-full border px-4 text-[13px] ${on ? "border-accent bg-accent font-bold text-[#fff] dark:text-accent-ink" : "border-line bg-raised font-semibold"}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {p.sleep && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-raised px-3.5 py-3">
          <span className="flex-1 text-[13px] leading-[18px]">
            {at ? (
              <>
                {t("هتقف الساعة")} <b>{en ? at : at.replace(/\d/g, (d) => toArabicDigits(Number(d)))}</b>
              </>
            ) : (
              t("هتقف لما التلاوة دي تخلص")
            )}
          </span>
          <button type="button" onClick={() => p.setSleepTimer(null)} className="h-[34px] px-3 text-[13px] font-bold text-[#B42318] dark:text-[#F97066]">
            {t("إلغاء المؤقّت")}
          </button>
        </div>
      )}
      <div className="border-t border-line pt-1">
        <MorningRow title={t("وصحّيني عليها")} className="py-2" />
      </div>
    </Sheet>
  );
}

function MoonIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    </svg>
  );
}

function RadioGlyph({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={className}>
      <circle cx="12" cy="12" r="2" />
      <path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8" />
    </svg>
  );
}

function Chevron() {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="flex-none text-muted ltr:rotate-180">
      <path d="m15 6-6 6 6 6" />
    </svg>
  );
}


function LiveCount({ n }: { n: string }) {
  const { t } = useL();
  return (
    <span className="flex flex-none items-center gap-[5px] text-[11px] text-muted" title={t("بيسمعوا دلوقتي")}>
      <span aria-hidden className="h-[5px] w-[5px] rounded-full bg-[#E5484D]" />
      {n}
    </span>
  );
}

/** «٣٤٢ بيسمعوا دلوقتي» بدواير ملونة صغيرة */
function Listeners({ n, dots = true }: { n: string; dots?: boolean }) {
  const { t } = useL();
  return (
    <span className="relative inline-flex items-center gap-2 text-xs leading-4 text-[#F4EEE1]/80">
      {dots && (
        <span aria-hidden className="flex">
          {["#CDAA62", "#5C8C77", "#8E6A9E", "#C98A5B"].map((c, i) => (
            <span key={c} className="h-[18px] w-[18px] rounded-full border-2 border-[#143529]" style={{ background: c, marginInlineStart: i ? -6 : 0 }} />
          ))}
        </span>
      )}
      <span>
        <b className="text-[#F4EEE1]">{n}</b> {t("بيسمعوا دلوقتي")}
      </span>
    </span>
  );
}

/** «صباحك بالإذاعة»: إشعار كل يوم في الميعاد، الضغط عليه بيفتح الإذاعة وتشتغل */
function MorningRow({ title, className = "p-3.5" }: { title?: string; className?: string }) {
  const { t, toArabicDigits, en } = useL();
  const [time, setTime] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    setTime(radioMorningTime());
    setReady(true);
  }, []);
  const on = !!time;
  const shown = time ?? "07:00";
  const [h, m] = shown.split(":").map(Number);
  const label = en
    ? `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
    : `${toArabicDigits(h % 12 || 12)}:${String(m).padStart(2, "0").replace(/\d/g, (d) => toArabicDigits(Number(d)))} ${h < 12 ? "ص" : "م"}`;
  const why = (s: PushState) =>
    s === "needs-install" ? t("على الآيفون: ضيف الموقع للشاشة الرئيسية الأول") : s === "denied" ? t("الإشعارات مقفولة من إعدادات المتصفح") : t("المتصفح ده مش بيدعم الإشعارات");

  const set = async (next: string | null) => {
    setBusy(true);
    setNote(null);
    try {
      if (next) {
        const s = await enableRadioMorning(next);
        if (s === "on") setTime(next);
        else setNote(why(s));
      } else {
        await disableRadioMorning();
        setTime(null);
      }
    } catch {
      setNote(t("حصلت مشكلة، جرّب تاني"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-ink text-gold">
          <SunriseIcon className="h-5 w-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-sm leading-5">{title ?? t("صباحك بالإذاعة")}</b>
          <span className="text-xs leading-4 text-muted">{t("تنبيه كل يوم {x}، تدوس عليه تشتغل على طول", { x: label })}</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={title ?? t("صباحك بالإذاعة")}
          disabled={!ready || busy}
          onClick={() => set(on ? null : shown)}
          className={`relative h-7 w-[46px] flex-none rounded-full transition-colors disabled:opacity-60 ${on ? "bg-accent" : "bg-line-strong"}`}
        >
          <span className={`absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow transition-all ${on ? "start-[21px]" : "start-[3px]"}`} />
        </button>
      </div>
      {on && (
        <label className="flex items-center justify-between gap-3 rounded-xl bg-raised px-3 py-2 text-[13px]">
          {t("الميعاد")}
          <input
            type="time"
            value={shown}
            onChange={(e) => e.target.value && set(e.target.value)}
            className="rounded-lg border border-line bg-surface px-2 py-1 text-[13px] tabular-nums"
          />
        </label>
      )}
      {note && <p className="text-xs text-[#B42318] dark:text-[#F97066]">{note}</p>}
    </div>
  );
}

function UsersIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={className}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 19a6 6 0 0 1 12 0M16 5.2a3.2 3.2 0 0 1 0 6M18 13.5a6 6 0 0 1 3 5.5" />
    </svg>
  );
}

function SunriseIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 18h18M6.3 14a5.7 5.7 0 0 1 11.4 0M12 3v4M4.2 7.2l1.6 1.6M19.8 7.2l-1.6 1.6M9 5.5l3-2.5 3 2.5" />
    </svg>
  );
}
