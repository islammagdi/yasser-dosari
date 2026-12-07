"use client";

import { useEffect, useId, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { Recording } from "@/types";
import { CATEGORY_COVERS, getCategory } from "@/lib/categories";
import { useCoverTint } from "@/lib/coverTint";
import { surahsMentioned } from "@/lib/surahIndex";
import { SOURCE_CHANNEL, isFromChannel } from "@/lib/site";
import { isPlayable } from "@/lib/labels";
import { lockScroll } from "@/lib/scrollLock";
import { useFavorites } from "@/lib/useFavorites";
import { useProgressTime } from "@/lib/useProgress";
import { track } from "@/lib/stats/track";
import { usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import { AddToPlaylist } from "./AddToPlaylist";
import { SaveOffline } from "./SaveOffline";
import { ReportProblem } from "./ReportProblem";
import { HeartIcon, PauseIcon, PlayIcon } from "./icons";

/**
 * رأس صفحة التلاوة على الموبايل (أقل من md):
 * خلفية بلون الغلاف بتبهت لحد لون الصفحة، الغلاف في النص، والعنوان وجنبه «شارك» و«⋯»،
 * وبعدها «استمع» والمفضلة والقايمة. الحاجات الأقل استخدامًا (الحفظ، والسور، ونسخ اللينك، والإبلاغ) في «⋯».
 * من md وفوق: RecordingDetail زي ما هو.
 */
export function RecordingHeroMobile({ recording: r, queue }: { recording: Recording; queue: Recording[] }) {
  const { formatDuration, toArabicDigits, t, surahName, recTitle, recSubtitle, en } = useL();
  const [startAt, setStartAt] = useState(0);
  useEffect(() => {
    setStartAt(Math.max(0, Number(new URLSearchParams(window.location.search).get("t")) || 0));
  }, []);
  const p = usePlayer();
  const resumeSec = useProgressTime(r.id);
  const fav = useFavorites();
  const category = getCategory(r.category);
  const tint = useCoverTint(r.imageUrl ?? CATEGORY_COVERS[r.category]);
  const [menu, setMenu] = useState(false);
  const isCurrent = p.current?.id === r.id;
  const playingNow = isCurrent && p.isPlaying;
  const favorite = fav.isFavorite(r.id);
  const number = r.surah ?? r.night;
  const title = recTitle(r);
  const path = `/${r.category}/${r.id}`;

  const at = isCurrent && p.currentTime > 5 ? Math.floor(p.currentTime) : 0;
  const url = () => `${window.location.origin}${en ? "/en" : ""}${path}${at ? `?t=${at}` : ""}`;
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: title, url: url() });
        track({ type: "share", id: r.id });
      } catch {
        /* المستخدم قفل قايمة المشاركة */
      }
    } else setMenu(true);
  };

  return (
    <article className="relative flex flex-col gap-5">
      {/* خلفية من روح الغلاف: بتبهت تمامًا قبل العنوان عشان الكلام يفضل واضح */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-4 -top-24 h-[340px]"
        style={{
          background: `linear-gradient(180deg, hsl(${tint.h} ${Math.min(tint.s, 55)}% 32% / .55) 0%, hsl(${tint.h} ${Math.min(tint.s, 55)}% 28% / .25) 45%, transparent 100%)`,
        }}
      />
      <RecordingCover
        recording={r}
        size="lg"
        label={number != null ? toArabicDigits(number) : undefined}
        sizes="220px"
        className="relative mx-auto aspect-square w-[220px] rounded-3xl shadow-float"
      />

      <div className="relative flex flex-col gap-1.5">
        {category && (
          <Link href={`/${category.slug}`} className="self-start text-[13px] font-semibold text-gold">
            {t(category.title)}
          </Link>
        )}
        <div className="flex items-start gap-2">
          <h1 className="min-w-0 flex-1 font-display text-[26px] font-bold leading-snug">{title}</h1>
          <button type="button" onClick={share} aria-label={t("مشاركة")} className="grid h-11 w-11 flex-none place-items-center rounded-full border border-line-strong">
            <ShareIcon />
          </button>
          <button
            type="button"
            onClick={() => setMenu(true)}
            aria-haspopup="dialog"
            aria-label={t("خيارات أكتر")}
            className="grid h-11 w-11 flex-none place-items-center rounded-full border border-line-strong"
          >
            <MoreIcon />
          </button>
        </div>
        {(recSubtitle(r) || r.durationSec) && (
          <p className="text-sm text-muted">{[recSubtitle(r), r.durationSec ? formatDuration(r.durationSec) : ""].filter(Boolean).join(" · ")}</p>
        )}
        {/* ذكر المصدر: شرط إذن صاحب القناة */}
        {isFromChannel(r.id) && (
          <p className="text-xs text-muted">
            {t("المصدر: قناة")}{" "}
            <a href={SOURCE_CHANNEL.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-gold-soft">
              «{SOURCE_CHANNEL.name}»
            </a>{" "}
            {t("على يوتيوب")}
          </p>
        )}
      </div>

      <div className="relative flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => (isCurrent ? p.toggle() : p.playQueue(queue, 0, startAt || undefined))}
          disabled={!isPlayable(r)}
          className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-full bg-accent pe-5 ps-2 text-[17px] font-semibold text-accent-ink shadow-glow disabled:opacity-40 disabled:shadow-none"
        >
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-accent-ink text-accent">
            {playingNow ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
          </span>
          <span className="truncate">
            {playingNow
              ? t("إيقاف مؤقت")
              : startAt && !isCurrent
                ? t("استمع من {x}", { x: formatDuration(startAt) })
                : resumeSec && !isCurrent
                  ? t("أكمل من {x}", { x: formatDuration(resumeSec) })
                  : t("استمع")}
          </span>
        </button>
        <button
          type="button"
          onClick={() => fav.toggle(r.id)}
          aria-pressed={favorite}
          aria-label={favorite ? t("إزالة من المفضلة") : t("إضافة إلى المفضلة")}
          className={`grid h-14 w-14 flex-none place-items-center rounded-full border border-line-strong ${favorite ? "text-[#E5636B]" : "text-text"}`}
        >
          <HeartIcon filled={favorite} className="h-6 w-6" />
        </button>
        <AddToPlaylist recording={r} buttonClassName="grid h-14 w-14 flex-none place-items-center rounded-full border border-line-strong" />
      </div>

      {menu && (
        <MoreSheet
          recording={r}
          title={title}
          url={url}
          onClose={() => setMenu(false)}
          surahs={r.category === "mushaf" ? [] : surahsMentioned(r)}
          surahName={surahName}
          position={() => (isCurrent ? p.currentTime : resumeSec ?? 0)}
        />
      )}
    </article>
  );
}

function MoreSheet({
  recording: r,
  title,
  url,
  surahs,
  surahName,
  position,
  onClose,
}: {
  recording: Recording;
  title: string;
  url: () => string;
  surahs: number[];
  surahName: (n: number) => string;
  position: () => number;
  onClose: () => void;
}) {
  const { t, en } = useL();
  const titleId = useId();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const unlock = lockScroll();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => {
      unlock();
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      track({ type: "share", id: r.id });
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* المتصفح منع النسخ */
    }
  };
  const row = "flex min-h-[52px] w-full items-center gap-3.5 text-start text-[15px] font-semibold";
  const ico = "grid h-10 w-10 flex-none place-items-center rounded-xl bg-ink text-gold";

  return (
    <>
      <div aria-hidden onClick={onClose} className="fixed inset-0 z-[60] bg-black/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-x-0 bottom-0 z-[61] flex max-h-[85dvh] flex-col gap-1 overflow-y-auto rounded-t-[28px] bg-raised px-[18px] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2.5 text-text shadow-float"
      >
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-fg/15" />
        <div className="mb-1.5 flex items-center gap-3 border-b border-line pb-3.5">
          <RecordingCover recording={r} className="h-12 w-12 flex-none rounded-xl" />
          <h2 id={titleId} className="line-clamp-2 text-[15px] font-bold">
            {title}
          </h2>
        </div>
        {surahs.map((n) => (
          <Link key={n} href={`/surah/${n}`} onClick={onClose} className={row}>
            <span className={ico}>
              <BookIcon />
            </span>
            {en ? `All recitations of Surah ${surahName(n)}` : `كل تلاوات سورة ${surahName(n)}`}
          </Link>
        ))}
        <button type="button" onClick={copy} className={row}>
          <span className={ico}>
            <LinkIcon />
          </span>
          {copied ? t("اتنسخ") : t("انسخ الرابط")}
        </button>
        <div className="py-2">
          <SaveOffline recording={r} />
        </div>
        <div className="py-1">
          <ReportProblem id={r.id} category={r.category} position={position} />
        </div>
      </div>
    </>
  );
}

const svg = { "aria-hidden": true, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const ShareIcon = () => (
  <svg {...svg} className="h-5 w-5">
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
    <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
  </svg>
);
const MoreIcon = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
    <circle cx="5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="19" cy="12" r="1.8" />
  </svg>
);
const BookIcon = () => (
  <svg {...svg} className="h-5 w-5">
    <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z" />
    <path d="M12 6.5v13" />
  </svg>
);
const LinkIcon = () => (
  <svg {...svg} className="h-5 w-5">
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
