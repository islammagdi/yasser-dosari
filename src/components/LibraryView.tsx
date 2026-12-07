"use client";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { useFavorites } from "@/lib/useFavorites";
import { usePlaylists } from "@/lib/usePlaylists";
import { useKhatma } from "@/lib/useKhatma";
import { useInProgress } from "@/lib/useProgress";
import { formatSize, useOffline } from "@/lib/offline";
import { FEEDBACK_URL, feedbackHref } from "@/lib/site";
import { useSync } from "./SyncProvider";
import { usePlayer } from "./PlayerProvider";
import { PlaylistCover } from "./PlaylistCover";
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
  const longPress = useLongPress();
  const radioOnAir = Boolean(player.radio && player.isPlaying);

  // صفر بالأرقام العربي شكله نقطة (٠)، فالفاضي بيتكتب كلام
  const count = (n: number) => (n ? recitationsLabel(n) : t("لسه فاضية"));
  const devices = Object.keys(sync.devices).length;

  const pinned = [
    {
      href: "/favorites",
      title: "المفضلة",
      meta: fav.ready ? count(fav.ids.length) : "",
      icon: <HeartIcon filled className="h-6 w-6 text-[#E7CD94]" />,
      tone: "from-[#7A2338] to-[#35101C]",
    },
    {
      href: "/saved",
      title: "المحفوظ بدون نت",
      meta: off.items.length ? `${recitationsLabel(off.items.length)} · ${formatSize(off.totalSize, lang)}` : count(0),
      icon: <DownloadIcon />,
      tone: "from-[#1E4A3C] to-[#0F2A21]",
    },
    {
      href: "/mushaf",
      title: "ختمتي",
      meta: khatma.ready ? (en ? `${khatma.count} of 114 surahs` : `${toArabicDigits(khatma.count)} من ١١٤ سورة`) : "",
      icon: <BookIcon />,
      tone: "from-[#6A4F1C] to-[#241A08]",
    },
  ];

  const more = [
    { href: "/radio", title: "الإذاعة", live: radioOnAir },
    { href: "/imamate", title: "جدول الإمامة" },
    { href: "/surah", title: "التلاوات بالسور" },
    { href: "/about", title: "عن الموقع" },
  ];

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-7">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-bold">{t("مكتبتي")}</h1>
        <Link href="/settings" aria-label={t("الإعدادات")} className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface">
          <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
          </svg>
        </Link>
      </div>

      {/* ربط الأجهزة */}
      {sync.linked ? (
        <section className="flex flex-col gap-3 rounded-3xl border border-line bg-gradient-to-bl from-gold/15 to-transparent p-4">
          <div className="flex items-center gap-3.5">
            <span className="grid h-14 w-14 flex-none place-items-center rounded-2xl bg-deep text-[#E7CD94]">
              <DevicesIcon className="h-7 w-7" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[17px] font-bold">{en ? `Linked · ${devices} devices` : `مربوط · ${devices === 2 ? "جهازين" : `${toArabicDigits(devices)} أجهزة`}`}</span>
              <span className="text-[13px] font-semibold text-[#2E7D5B] dark:text-[#6FCF97]">● {syncedAgo(sync.lastSync, en, toArabicDigits)}</span>
            </span>
          </div>
          <button type="button" onClick={() => sync.open("manage")} className="flex min-h-11 items-center justify-between border-t border-line pt-3 text-sm font-semibold">
            {t("إدارة الأجهزة")}
            <Chevron />
          </button>
        </section>
      ) : (
        <section className="flex flex-col gap-4 rounded-3xl border border-line bg-gradient-to-bl from-gold/15 to-transparent p-4">
          <div className="flex items-center gap-3.5">
            <span className="grid h-14 w-14 flex-none place-items-center rounded-2xl bg-deep text-[#E7CD94]">
              <DevicesIcon className="h-7 w-7" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[17px] font-bold leading-6">{t("مكتبتك على كل أجهزتك")}</span>
              <span className="text-[13px] text-muted">{t("قوايمك ومفضلتك على كل أجهزتك")}</span>
            </span>
          </div>
          <div className="grid grid-cols-[1.3fr_1fr] gap-2">
            <button type="button" onClick={() => sync.open("share")} className="min-h-12 rounded-full bg-accent text-[15px] font-semibold text-[#fff] dark:text-accent-ink">
              {t("اربط جهاز")}
            </button>
            <button type="button" onClick={() => sync.open("enter")} className="min-h-12 rounded-full border border-line-strong text-[15px] font-semibold">
              {t("عندي كود")}
            </button>
          </div>
        </section>
      )}

      <ul className="flex flex-col">
        {pinned.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="flex min-h-[72px] items-center gap-3 rounded-2xl py-2 transition-colors hover:text-gold-soft">
              <span className={`flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-gradient-to-br shadow-float ${p.tone}`}>{p.icon}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[16px] font-semibold leading-6">{t(p.title)}</span>
                <span className="min-h-4 text-xs text-muted">{p.meta}</span>
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>

      {/* سمعتها مؤخرًا: بيكمّل من مكانه */}
      {recent.length > 0 && (
        <section aria-labelledby="recent-title" className="flex flex-col gap-3">
          <h2 id="recent-title" className="text-lg font-bold">
            {t("سمعتها مؤخرًا")}
          </h2>
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
        </section>
      )}

      {/* قوايمك */}
      <section aria-labelledby="lists-title" className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 id="lists-title" className="text-lg font-bold">
            {t("قوايمك")}
          </h2>
          <Link href="/playlists" className="text-sm font-semibold text-gold-soft">
            {pl.lists.length ? t("عرض الكل") : t("قايمة جديدة")}
          </Link>
        </div>
        {pl.ready && pl.lists.length === 0 && (
          <Link href="/playlists" className="flex min-h-16 items-center gap-3 rounded-2xl border border-dashed border-line-strong px-4 text-sm text-muted">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-surface text-xl text-gold">+</span>
            {t("اعمل قايمة للتلاوات اللي بتحب ترجعلها")}
          </Link>
        )}
        <ul className="flex flex-col">
          {pl.lists.slice(0, 6).map((l) => (
            <li key={l.id}>
              <Link href={`/playlists/${l.id}`} className="flex min-h-[72px] items-center gap-3 py-2 transition-colors hover:text-gold-soft">
                <PlaylistCover id={l.id} name={l.name} className="!p-2 h-14 w-14 flex-none rounded-2xl" nameClassName="text-[9px]" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[16px] font-semibold leading-6">{l.name}</span>
                  <span className="text-xs text-muted">{count(l.items.length)}</span>
                </span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div aria-hidden className="h-px bg-fg/10" />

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
