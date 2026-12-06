"use client";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { useFavorites } from "@/lib/useFavorites";
import { usePlaylists } from "@/lib/usePlaylists";
import { formatSize, useOffline } from "@/lib/offline";
import { FEEDBACK_URL, feedbackHref } from "@/lib/site";
import { useSync } from "./SyncProvider";
import { usePlayer } from "./PlayerProvider";
import { DevicesIcon, HeartIcon, PlaylistIcon } from "./icons";

/**
 * «مكتبتي» (تاب في شريط الموبايل): حاجات الزائر نفسه.
 * ربط الأجهزة، والمفضلة والقوايم والمحفوظ، وتحتهم باقي الصفحات اللي كانت في «المزيد».
 * نسخة مبدئية: التصميم الكامل (القوايم بالأغلفة، وسمعتها مؤخرًا، والختمة) في باتش لوحده.
 */
export function LibraryView() {
  const { t, lang, recitationsLabel, toArabicDigits } = useL();
  const fav = useFavorites();
  const pl = usePlaylists();
  const off = useOffline();
  const sync = useSync();
  const player = usePlayer();
  const radioOnAir = Boolean(player.radio && player.isPlaying);

  const lists = pl.lists.length;
  // صفر بالأرقام العربي شكله نقطة (٠)، فالفاضي بيتكتب كلام
  const count = (n: number) => (n ? recitationsLabel(n) : t("لسه فاضية"));
  const listsLabel = lang === "en" ? !lists ? t("لسه فاضية") : `${lists} ${lists === 1 ? "playlist" : "playlists"}` : !lists ? t("لسه فاضية") : lists === 1 ? "قايمة واحدة" : `${toArabicDigits(lists)} قوايم`;

  const pinned = [
    {
      href: "/favorites",
      title: "المفضلة",
      meta: fav.ready ? count(fav.ids.length) : "",
      icon: <HeartIcon filled className="h-6 w-6 text-[#E7CD94]" />,
      tone: "from-[#5A1F33] to-[#2A0E18]",
    },
    {
      href: "/playlists",
      title: "قوائم التشغيل",
      meta: pl.ready ? listsLabel : "",
      icon: <PlaylistIcon className="h-6 w-6 text-[#E7CD94]" />,
      tone: "from-[#2B2F5C] to-[#141633]",
    },
    {
      href: "/saved",
      title: "المحفوظات (بدون إنترنت)",
      meta: off.items.length ? `${recitationsLabel(off.items.length)} · ${formatSize(off.totalSize, lang)}` : count(0),
      icon: <DownloadIcon />,
      tone: "from-[#1E4A3C] to-[#0F2A21]",
    },
  ];

  const more = [
    { href: "/radio", title: "الإذاعة", live: radioOnAir },
    { href: "/imamate", title: "جدول الإمامة" },
    { href: "/surah", title: "التلاوات بالسور" },
    { href: "/about", title: "عن الموقع" },
  ];

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <h1 className="font-display text-3xl font-bold">{t("مكتبتي")}</h1>

      {/* ربط الأجهزة: ميزة مهمة، فواخدة كارت لوحدها فوق */}
      <button
        type="button"
        onClick={() => sync.open()}
        className="flex items-center gap-4 rounded-3xl border border-line bg-gradient-to-bl from-gold/15 to-transparent p-4 text-start transition-colors hover:border-gold/50"
      >
        <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-deep text-[#E7CD94]">
          <DevicesIcon className="h-7 w-7" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[17px] font-bold leading-6">{sync.linked ? t("أجهزتك المربوطة") : t("اربط أجهزتك")}</span>
          {sync.linked ? (
            <span className="text-[13px] font-semibold text-[#2E7D5B] dark:text-[#6FCF97]">● {t("متزامن")}</span>
          ) : (
            <span className="text-[13px] text-muted">{t("مفضلتك وقوايمك على كل أجهزتك")}</span>
          )}
        </span>
        <Chevron />
      </button>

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
    </div>
  );
}

const Chevron = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px] flex-none text-muted rtl:rotate-0 ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m15 6-6 6 6 6" />
  </svg>
);

const DownloadIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6 text-[#E7CD94]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v8M8.5 12.5l3.5 3.5 3.5-3.5" />
  </svg>
);
