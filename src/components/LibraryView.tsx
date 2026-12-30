"use client";

import { useState } from "react";
import { useL } from "@/lib/i18n/client";
import type { Recording } from "@/types";
import { CATEGORY_TONES } from "./libraryTones";
import Link from "@/lib/i18n/nav";
import { PlaylistCover } from "./PlaylistCover";
import { useFavorites } from "@/lib/useFavorites";
import { usePlaylists } from "@/lib/usePlaylists";
import { useKhatma } from "@/lib/useKhatma";
import { useInProgress } from "@/lib/useProgress";
import { formatSize, useOffline } from "@/lib/offline";
import { FEEDBACK_URL, feedbackHref } from "@/lib/site";
import { FollowFooter } from "./FollowFooter";
import { useSync } from "./SyncProvider";
import { usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import { useLongPress, useRecordingMenu } from "./RecordingMenu";
import { DevicesIcon, HeartIcon, PlayIcon } from "./icons";

/**
 * «مكتبتي» (تاب في شريط الموبايل): حاجات الزائر نفسه.
 * 1. ربط الأجهزة: كارت كبير (ميزة مهمة)، بنسختين: مش مربوط / مربوط.
 * 2. المفضلة، والمحفوظ بدون نت، وختمتي.
 * 3. سمعتها مؤخرًا: اللي بدأها ومخلصهاش، بيكمّل من مكانه.
 * 4. قوايمك بأغلفتها.
 * 5. باقي الصفحات اللي كانت في «المزيد».
 */
export function LibraryView() {
  const { t, lang, en, recitationsLabel, toArabicDigits, recTitle, formatDuration } = useL();
  const fav = useFavorites();
  const pl = usePlaylists();
  const off = useOffline();
  const khatma = useKhatma();
  const sync = useSync();
  const player = usePlayer();
  const recent = useInProgress(10).filter((e) => e.d > 0 && e.t < e.d - 5);
  const menu = useRecordingMenu();
  const [showRecent, setShowRecent] = useState(false);
  const longPress = useLongPress();
  const radioOnAir = Boolean(player.radio && player.isPlaying);

  // صفر بالأرقام العربي شكله نقطة (٠)، فالفاضي بيتكتب كلام
  const count = (n: number) => (n ? recitationsLabel(n) : t("لسه فاضية"));
  const devices = Object.keys(sync.devices).length;

  const khatmaRatio = khatma.ready ? Math.min(1, khatma.count / 114) : 0;
  const lastRecent = recent[0];
  const pinned = [
    {
      key: "fav",
      href: "/favorites",
      title: "المفضلة",
      meta: fav.ready ? count(fav.ids.length) : "",
      box: "from-[#5A1F33] to-[#2A0E18]",
      icon: <HeartIcon filled className="h-6 w-6 text-[#E7CD94]" />,
    },
    {
      key: "saved",
      href: "/saved",
      title: "المحفوظ بدون نت",
      meta: off.items.length ? `${recitationsLabel(off.items.length)} · ${formatSize(off.totalSize, lang)}` : count(0),
      box: "from-[#1E4A3C] to-[#0F2A21]",
      icon: <DownloadIcon />,
    },
    {
      key: "recent",
      href: null,
      title: "سمعتها مؤخرًا",
      meta: lastRecent ? playedAgo(lastRecent.at, en, toArabicDigits) : t("لسه فاضية"),
      box: "from-[#1F4258] to-[#0E2130]",
      icon: <HistoryIcon />,
    },
    {
      key: "khatma",
      href: "/mushaf",
      title: "ختمتي",
      meta: khatma.ready ? (en ? `${khatma.count} of 114 surahs` : `${toArabicDigits(khatma.count)} من ١١٤ سورة`) : "",
      box: "from-[#5C4416] to-[#2E220B]",
      icon: <Ring ratio={khatmaRatio} />,
    },
  ];

  // المصحف (القراءة) مالوش تاب في الشريط اللي تحت (مكانه بقى للمقتطفات)، فهو أول حاجة هنا
  const more = [
    { href: "/quran", title: "قراءة المصحف" },
    { href: "/radio", title: "الإذاعة", live: radioOnAir },
    { href: "/imamate", title: "جدول الإمامة" },
    { href: "/surah", title: "التلاوات بالسور" },
    { href: "/faq", title: "الأسئلة الشائعة" },
    { href: "/about", title: "عن الموقع" },
    { href: "/contact", title: "تواصل معنا" },
  ];

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-7">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold leading-8">{t("مكتبتي")}</h1>
        <div className="flex gap-2">
          <Link href="/settings" aria-label={t("الإعدادات")} className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface">
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </svg>
          </Link>
          <Link href="/playlists" aria-label={t("قايمة جديدة")} className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface">
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </Link>
        </div>
      </div>

      {/* ربط الأجهزة: كارت أخضر كبير (ميزة مهمة)، بنسختين */}
      <section
        aria-label={sync.linked ? t("الأجهزة المربوطة") : t("ربط الأجهزة")}
        className="relative flex flex-col gap-3.5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#245A49] via-[#163C30] to-[#0F2A21] p-4 text-[#F4EEE1] shadow-[0_22px_44px_-28px_rgba(15,42,33,.9)]"
      >
        <span aria-hidden className="pattern-stars pointer-events-none absolute inset-0 opacity-[0.07]" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            {sync.linked ? (
              <span className="flex items-center gap-1.5 text-[11px] font-semibold leading-[15px] text-[#9BE0BD]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#4FB286]" />
                {syncedAgo(sync.lastSync, en, toArabicDigits)}
              </span>
            ) : (
              <span className="text-[11px] font-semibold leading-[15px] text-[#E7CD94]">{t("جديد")}</span>
            )}
            <h2 className="text-[19px] font-bold leading-[26px]">
              {sync.linked ? (en ? `${devices} linked devices` : devices === 2 ? "جهازين مربوطين" : `${toArabicDigits(devices)} أجهزة مربوطة`) : t("مكتبتك على كل أجهزتك")}
            </h2>
            {!sync.linked && <span className="text-xs leading-[17px] text-[#F4EEE1]/75">{t("من غير حساب ولا باسوورد")}</span>}
          </div>
          <Devices linked={!!sync.linked} />
        </div>
        {sync.linked ? (
          <button type="button" onClick={() => sync.open("manage")} className="relative self-start text-xs font-semibold text-[#E7CD94]">
            {t("إدارة الأجهزة")} ›
          </button>
        ) : (
          <div className="relative flex gap-2">
            <button type="button" onClick={() => sync.open("share")} className="h-[46px] flex-1 rounded-full bg-[#CDAA62] text-sm font-bold text-[#1A1408]">
              {t("اربط جهاز")}
            </button>
            <button type="button" onClick={() => sync.open("enter")} className="h-[46px] rounded-full border border-[#E7CD94]/35 px-4 text-[13px] font-semibold">
              {t("عندي كود")}
            </button>
          </div>
        )}
      </section>

      <ul className="flex flex-col">
        {pinned.map((p) => {
          const inner = (
            <>
              <span className={`grid h-14 w-14 flex-none place-items-center rounded-[14px] bg-gradient-to-br shadow-float ${p.box}`}>{p.icon}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-semibold leading-[21px]">{t(p.title)}</span>
                <span className="min-h-4 text-xs leading-4 text-muted">{p.meta}</span>
              </span>
              <span className={p.key === "recent" && showRecent ? "-rotate-90 transition-transform" : "transition-transform"}>
                <Chevron />
              </span>
            </>
          );
          return (
            <li key={p.key}>
              {p.href ? (
                <Link href={p.href} className="flex items-center gap-3 py-2 transition-colors hover:text-gold-soft">
                  {inner}
                </Link>
              ) : (
                <button type="button" onClick={() => setShowRecent((v) => !v)} aria-expanded={showRecent} className="flex w-full items-center gap-3 py-2 text-start">
                  {inner}
                </button>
              )}
              {/* «سمعتها مؤخرًا» بتفتح تحتها: اللي بدأته ومخلصتوش، والدوسة بتكمّل من مكانها */}
              {p.key === "recent" && showRecent && recent.length > 0 && (
                <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {recent.map((e) => (
                    <li key={e.rec.id} className="w-[132px] flex-none snap-start">
                      <button
                        type="button"
                        onClick={() => (player.current?.id === e.rec.id ? player.toggle() : player.playQueue([e.rec], 0, e.t))}
                        {...longPress(() => menu.open(e.rec))}
                        className="flex w-full select-none flex-col gap-2 text-start [-webkit-touch-callout:none]"
                      >
                        <span className="relative block overflow-hidden rounded-2xl">
                          <RecordingCover recording={e.rec} sizes="132px" className="aspect-square w-full" />
                          <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-black/40">
                            <span className="absolute inset-y-0 start-0 bg-[#E7CD94]" style={{ width: `${Math.min(100, (e.t / e.d) * 100)}%` }} />
                          </span>
                          <span className="absolute bottom-2.5 end-2 grid h-8 w-8 place-items-center rounded-full bg-[#E7CD94] text-[#2A1E08] shadow-float">
                            <PlayIcon className="h-3 w-3" />
                          </span>
                        </span>
                        <span className="line-clamp-2 text-[13px] font-semibold leading-5">{recTitle(e.rec)}</span>
                        <span className="text-[11px] text-muted">{en ? `${formatDuration(e.d - e.t)} left` : `باقي ${formatDuration(e.d - e.t)}`}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      <div aria-hidden className="h-px bg-line" />

      {/* قوايمك */}
      <section aria-labelledby="lists-title" className="flex flex-col gap-1">
        <div className="flex items-center justify-between pb-1">
          <h2 id="lists-title" className="text-[19px] font-bold leading-[26px]">
            {t("قوايمك")}
          </h2>
          {pl.lists.length > 0 && (
            <Link href="/playlists" className="text-xs font-semibold text-muted">
              {t("عرض الكل")}
            </Link>
          )}
        </div>
        {pl.ready && pl.lists.length === 0 && (
          <Link href="/playlists" className="flex min-h-16 items-center gap-3 rounded-2xl border border-dashed border-line-strong px-4 text-sm text-muted">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-surface text-xl text-gold">+</span>
            {t("اعمل قايمة للتلاوات اللي بتحب ترجعلها")}
          </Link>
        )}
        <ul className="flex flex-col">
          {[...pl.lists]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, 8)
            .map((l) => {
              const secs = l.items.reduce((n, r) => n + (r.durationSec ?? 0), 0);
              return (
                <li key={l.id}>
                  <Link href={`/playlists/${l.id}`} className="flex items-center gap-3 py-2 transition-colors hover:text-gold-soft">
                    {/* نفس كوفر القايمة اللي جوه صفحتها (لونها وزخرفتها واسمها)، بس صغير */}
                    <PlaylistCover id={l.id} name={l.name} className="h-14 w-14 flex-none rounded-xl !p-1.5" nameClassName="!line-clamp-2 text-[11px]" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-semibold leading-[21px]">{l.name}</span>
                      <span className="text-xs leading-4 text-muted">{[count(l.items.length), secs ? formatDuration(secs) : ""].filter(Boolean).join(" · ")}</span>
                    </span>
                    <Chevron />
                  </Link>
                </li>
              );
            })}
        </ul>
      </section>

      <div aria-hidden className="h-px bg-line" />

      <ul className="flex flex-col">
        {more.map((m) => (
          <li key={m.href}>
            <Link href={m.href} className="flex min-h-14 items-center gap-3 rounded-2xl px-1 text-[16px] transition-colors hover:text-gold-soft">
              <span className="flex-1">{t(m.title)}</span>
              {m.live && <span aria-label={t("شغّالة")} className="h-2 w-2 animate-pulse rounded-full bg-[#E5484D] motion-reduce:animate-none" />}
              <Chevron />
            </Link>
          </li>
        ))}
        <li>
          <a
            href={feedbackHref}
            {...(FEEDBACK_URL ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="flex min-h-14 items-center rounded-2xl px-1 text-[16px] font-semibold text-gold-soft"
          >
            {t("اقترح تحسينًا")}
          </a>
        </li>
      </ul>

      <FollowFooter />
      {menu.node}
    </div>
  );
}

/** «اتزامن من دقيقة» */
function syncedAgo(at: number, en: boolean, digits: (n: number) => string): string {
  if (!at) return en ? "Synced" : "متزامن";
  const min = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (en) return min < 1 ? "Synced just now" : min < 60 ? `Synced ${min} min ago` : `Synced ${Math.round(min / 60)} h ago`;
  if (min < 1) return "اتزامن دلوقتي";
  if (min === 1) return "اتزامن من دقيقة";
  if (min < 60) return `اتزامن من ${digits(min)} دقيقة`;
  const h = Math.round(min / 60);
  return h === 1 ? "اتزامن من ساعة" : h < 24 ? `اتزامن من ${digits(h)} ساعات` : "اتزامن من يوم أو أكتر";
}

const Chevron = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px] flex-none text-muted ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m15 6-6 6 6 6" />
  </svg>
);

const DownloadIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6 text-[#E7CD94]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v8M8.5 12.5l3.5 3.5 3.5-3.5" />
  </svg>
);

const BookIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6 text-[#E7CD94]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z" />
    <path d="M12 6.5v13" />
  </svg>
);

/** «آخرها من ساعتين» */
function playedAgo(at: number, en: boolean, digits: (n: number) => string): string {
  const min = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (en) return min < 60 ? `Last one ${Math.max(1, min)} min ago` : min < 1440 ? `Last one ${Math.round(min / 60)} h ago` : `Last one ${Math.round(min / 1440)} d ago`;
  if (min < 60) return min <= 1 ? "آخرها من دقيقة" : `آخرها من ${digits(min)} دقيقة`;
  const h = Math.round(min / 60);
  if (h < 24) return h === 1 ? "آخرها من ساعة" : h === 2 ? "آخرها من ساعتين" : `آخرها من ${digits(h)} ساعات`;
  const d = Math.round(h / 24);
  return d === 1 ? "آخرها امبارح" : `آخرها من ${digits(d)} أيام`;
}

/** غلاف القايمة: موزاييك ٢×٢ بألوان أقسام أول ٤ تلاوات فيها (زي التصميم) */
function Mosaic({ items }: { items: Recording[] }) {
  const cells = [0, 1, 2, 3].map((i) => items[i] ?? items[0]);
  return (
    <span className="grid h-14 w-14 flex-none grid-cols-2 grid-rows-2 overflow-hidden rounded-[14px] shadow-float">
      {cells.map((r, i) => (
        <span key={i} className={`bg-gradient-to-br ${r ? CATEGORY_TONES[r.category] : CATEGORY_TONES.fard}`} />
      ))}
    </span>
  );
}

function Ring({ ratio }: { ratio: number }) {
  const c = 75.4;
  return (
    <svg aria-hidden viewBox="0 0 32 32" className="h-8 w-8 -rotate-90">
      <circle cx="16" cy="16" r="12" fill="none" stroke="rgba(244,238,225,.25)" strokeWidth="3" />
      <circle cx="16" cy="16" r="12" fill="none" stroke="#E7CD94" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - ratio)} />
    </svg>
  );
}

/** مربوط: خط متصل ونقطة. مش مربوط: خط متقطع */
function Devices({ linked }: { linked: boolean }) {
  const dev = (path: React.ReactNode) => (
    <span className="relative grid h-[52px] w-[52px] place-items-center rounded-2xl bg-[#F4EEE1]/10">
      <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {path}
      </svg>
      {linked && <span className="absolute -start-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-[#0F2A21] bg-[#4FB286]" />}
    </span>
  );
  return (
    <div aria-hidden className="flex flex-none items-center gap-1.5">
      {dev(
        <>
          <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
          <path d="M11 18.5h2" />
        </>,
      )}
      <svg viewBox="0 0 44 12" className="h-3 w-11">
        <path d="M2 6h40" stroke="#E7CD94" strokeWidth="2" strokeLinecap="round" strokeDasharray={linked ? undefined : "3 5"} />
        {linked && <circle cx="22" cy="6" r="5" fill="#E7CD94" />}
      </svg>
      {dev(
        <>
          <rect x="4" y="5" width="16" height="11" rx="1.5" />
          <path d="M2 19h20" />
        </>,
      )}
    </div>
  );
}

const HistoryIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-[26px] w-[26px] text-[#E7CD94]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <path d="M3 4v4h4" />
    <path d="M12 8v4l3 2" />
  </svg>
);
