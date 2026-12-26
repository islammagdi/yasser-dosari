"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { Recording } from "@/types";
import { CATEGORY_COVERS } from "@/lib/categories";
import { useCoverTint } from "@/lib/coverTint";
import { surahsMentioned } from "@/lib/surahIndex";
import { SOURCE_CHANNEL, isFromChannel } from "@/lib/site";
import { isPlayable } from "@/lib/labels";
import { useFavorites } from "@/lib/useFavorites";
import { useProgressTime } from "@/lib/useProgress";
import { usePlaylists } from "@/lib/usePlaylists";
import { track } from "@/lib/stats/track";
import { usePlayer } from "./PlayerProvider";
import { usePlayerActions } from "./PlayerMore";
import { RecordingCover } from "./RecordingCover";
import { RecordingMenu } from "./RecordingMenu";
import { HeartIcon, PauseIcon, PlayIcon } from "./icons";
import { useGoBack } from "./MobileBack";

/**
 * رأس صفحة التلاوة على الموبايل (أقل من md)، زي التصميم:
 * خلفية بروح لون الغلاف بتبهت لحد لون الصفحة (٣٤٠px)، ورجوع فوق، وغلاف كبير في النص،
 * والعنوان وجنبه «شارك» و«⋯»، وتحته السور، وبعدها المفضلة ولقايمة وحفظ، و«استمع» على الطرف.
 * من md وفوق: RecordingDetail زي ما هو.
 */
export function RecordingHeroMobile({ recording: r, queue }: { recording: Recording; queue: Recording[] }) {
  const { formatDuration, toArabicDigits, t, recTitle, recSubtitle, surahName, en } = useL();
  const goBack = useGoBack();
  const [startAt, setStartAt] = useState(0);
  // الحفظ بدون نت بيتعرف على الجهاز بس: يظهر بعد التحميل عشان السيرفر والمتصفح يرسموا نفس الحاجة
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setStartAt(Math.max(0, Number(new URLSearchParams(window.location.search).get("t")) || 0));
    setMounted(true);
  }, []);
  const p = usePlayer();
  const resumeSec = useProgressTime(r.id);
  const fav = useFavorites();
  const pl = usePlaylists();
  const act = usePlayerActions(r);
  const tint = useCoverTint(r.imageUrl ?? CATEGORY_COVERS[r.category]);
  const [menu, setMenu] = useState<null | "main" | "lists">(null);
  const isCurrent = p.current?.id === r.id;
  const playingNow = isCurrent && p.isPlaying;
  const favorite = fav.isFavorite(r.id);
  const inList = pl.lists.some((l) => l.items.some((x) => x.id === r.id));
  const number = r.surah ?? r.night;
  // الفروض زي التصميم: «صلاة العشاء» عنوان، والتاريخ في السطر اللي تحته
  const full = recTitle(r);
  const split = r.category === "fard" && full.includes("، ") ? [full.slice(0, full.indexOf("، ")), full.slice(full.indexOf("، ") + 2)] : null;
  const title = split ? split[0] : full;
  const weekday = r.date ? new Intl.DateTimeFormat(en ? "en" : "ar", { weekday: "long", timeZone: "UTC" }).format(new Date(`${r.date.slice(0, 10)}T12:00:00Z`)) : "";
  const subParts = (recSubtitle(r) || "").split(" · ").filter(Boolean);
  // السطر الوصفي: لو بيتكلم عن السور فالكبسولة الدهبي بتغني عنه، والباقي (زي «تلاوة عراقية») كبسولة عادية
  const tags = split ? subParts.filter((x) => !/^(من |From )/.test(x) && !/سورة|Surah/.test(x)) : [];
  const subLine = split
    ? [weekday, split[1], r.durationSec ? formatDuration(r.durationSec) : ""].filter(Boolean).join(" · ").replace(` · ${split[1]}`, ` ${split[1]}`)
    : [recSubtitle(r), r.durationSec ? formatDuration(r.durationSec) : ""].filter(Boolean).join(" · ");
  const surahs = r.category === "mushaf" ? [] : surahsMentioned(r);

  const share = async () => {
    const at = isCurrent && p.currentTime > 5 ? Math.floor(p.currentTime) : 0;
    const url = `${window.location.origin}${en ? "/en" : ""}/${r.category}/${r.id}${at ? `?t=${at}` : ""}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: full, text: full, url });
        track({ type: "share", id: r.id });
      } catch {
        /* المستخدم قفل قايمة المشاركة */
      }
    } else setMenu("main");
  };

  const action = "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-semibold leading-[14px]";
  const roundBtn = "grid h-11 w-11 flex-none place-items-center rounded-full border border-line bg-surface text-text";
  const hsl = (l: number, a: number) => `hsl(${tint.h} ${Math.min(tint.s, 55)}% ${l}% / ${a})`;

  return (
    <article className="relative -mx-4 -mt-6 flex flex-col gap-[22px] pb-2">
      {/* خلفية من روح الغلاف: بتبهت تمامًا قبل العنوان عشان الكلام يفضل واضح */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[400px]"
        style={{
          background: `radial-gradient(120% 80% at 50% 25%, ${hsl(34, 1)} 0%, ${hsl(26, 0.9)} 40%, transparent 85%), linear-gradient(180deg, ${hsl(20, 1)} 0%, ${hsl(20, 0.85)} 55%, ${hsl(20, 0.6)} 100%)`,
          // بتبهت لحد ما تختفي في لون الصفحة، فمفيش خط فاصل في الوضع الفاتح ولا الغامق
          WebkitMaskImage: "linear-gradient(180deg, #000 55%, transparent 100%)",
          maskImage: "linear-gradient(180deg, #000 55%, transparent 100%)",
        }}
      />
      <span aria-hidden className="pattern-stars pointer-events-none absolute inset-x-0 top-0 h-80 opacity-[0.06] [mask-image:linear-gradient(180deg,#000_50%,transparent)]" />

      <div className="relative px-2 pt-3">
        <button type="button" onClick={() => goBack(`/${r.category}`)} aria-label={t("رجوع")} className="grid h-11 w-11 place-items-center rounded-full text-[#F4EEE1]">
          <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px] ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </div>

      <RecordingCover
        recording={r}
        size="lg"
        label={number != null ? toArabicDigits(number) : undefined}
        sizes="260px"
        className="relative mx-auto aspect-square w-[260px] rounded-[30px] shadow-[0_30px_60px_-30px_rgba(15,42,33,.9)]"
      />

      <div className="relative flex flex-col gap-2.5 px-5">
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold leading-8">{title}</h1>
            {subLine && <p className="text-sm leading-5 text-muted">{subLine}</p>}
          </div>
          <button type="button" onClick={share} aria-label={t("مشاركة")} className={roundBtn}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="2.5" />
              <circle cx="6" cy="12" r="2.5" />
              <circle cx="18" cy="19" r="2.5" />
              <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
            </svg>
          </button>
          <button type="button" onClick={() => setMenu("main")} aria-haspopup="dialog" aria-label={t("خيارات أكتر")} className={roundBtn}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <circle cx="12" cy="5" r="1.2" />
              <circle cx="12" cy="12" r="1.2" />
              <circle cx="12" cy="19" r="1.2" />
            </svg>
          </button>
        </div>
        {(surahs.length > 0 || tags.length > 0) && (
          <div className="flex flex-wrap gap-2">
            {surahs.map((n) => (
              <Link key={n} href={`/surah/${n}`} className="flex h-[34px] items-center rounded-full bg-gold/15 px-3.5 text-[13px] font-semibold text-gold-soft">
                {en ? `Surah ${surahName(n)} ›` : `سورة ${surahName(n)} ›`}
              </Link>
            ))}
            {tags.map((x) => (
              <span key={x} className="flex h-[34px] items-center rounded-full border border-line px-3.5 text-[13px] text-muted">
                {x}
              </span>
            ))}
          </div>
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
        {act.note && <p className="text-sm text-gold-soft">{act.note}</p>}
      </div>

      {/* «استمع» الأول (أهم زرار، في أول السطر)، وبعده المفضلة ولقايمة وحفظ */}
      <div className="relative flex items-center gap-1.5 pe-3 ps-5">
        <button
          type="button"
          onClick={() => (isCurrent ? p.toggle() : p.playQueue(queue, 0, startAt || undefined))}
          disabled={!isPlayable(r)}
          className="flex h-[60px] flex-none items-center gap-2.5 rounded-full bg-accent pe-6 ps-5 text-base font-bold text-accent-ink shadow-float disabled:opacity-40"
        >
          {playingNow ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
          {playingNow
            ? t("إيقاف مؤقت")
            : startAt && !isCurrent
              ? t("استمع من {x}", { x: formatDuration(startAt) })
              : resumeSec && !isCurrent
                ? t("أكمل من {x}", { x: formatDuration(resumeSec) })
                : t("استمع")}
        </button>
        <div className="flex flex-1">
          <button
            type="button"
            onClick={() => fav.toggle(r.id)}
            aria-pressed={favorite}
            className={`${action} ${favorite ? "text-[#E5636B]" : "text-text"}`}
          >
            <HeartIcon filled={favorite} className="h-[22px] w-[22px]" />
            {t("المفضلة")}
          </button>
          <button type="button" onClick={() => setMenu("lists")} className={`${action} ${inList ? "text-gold-soft" : "text-text"}`}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 6h11M4 11h11M4 16h7M17 14v6M14 17h6" />
            </svg>
            {t("لقايمة")}
          </button>
          {mounted && act.canOffline && (
            <button type="button" onClick={act.toggleOffline} disabled={act.saving !== null} className={`${action} ${act.saved ? "text-gold-soft" : "text-text"}`}>
              <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                {act.saved ? <path d="m8 12.5 3 3 5-6" /> : <path d="M12 7.5v8M8.5 12.5l3.5 3.5 3.5-3.5" />}
              </svg>
              {act.saving !== null ? `${toArabicDigits(Math.round(act.saving))}${t("٪")}` : act.saved ? t("محفوظة") : t("حفظ")}
            </button>
          )}
        </div>
      </div>

      {menu && (
        <RecordingMenu
          recording={r}
          onPage
          startOnLists={menu === "lists"}
          onClose={() => setMenu(null)}
          position={() => (isCurrent ? p.currentTime : resumeSec ?? 0)}
        />
      )}
    </article>
  );
}
