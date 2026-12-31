"use client";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { useEffect, useState } from "react";
import type { Recording } from "@/types";
import { getCategory } from "@/lib/categories";
import { surahsMentioned } from "@/lib/surahIndex";
import { SOURCE_CHANNEL, isFromChannel } from "@/lib/site";
import { isPlayable } from "@/lib/labels";
import { useFavorites } from "@/lib/useFavorites";
import { useProgressTime } from "@/lib/useProgress";
import { usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import { AddToPlaylist } from "./AddToPlaylist";
import { usePlayerActions } from "./PlayerMore";
import { ReportProblem } from "./ReportProblem";
import { ShareBox } from "./ShareBox";
import { HeartIcon, PauseIcon, PlayIcon } from "./icons";

/** رأس صفحة التلاوة: الغلاف والعنوان والتشغيل والمفضلة والمشاركة */
export function RecordingDetail({ recording: r, queue }: { recording: Recording; queue: Recording[] }) {
  const { formatDuration, toArabicDigits, t, surahName, recTitle, recSubtitle } = useL();
  // "شارك من الدقيقة": ?t= بيتقري هنا في المتصفح، عشان الصفحة نفسها تتخزن جاهزة على السيرفر
  const [startAt, setStartAt] = useState(0);
  useEffect(() => {
    setStartAt(Math.max(0, Number(new URLSearchParams(window.location.search).get("t")) || 0));
  }, []);
  const p = usePlayer();
  // لو بدأها قبل كده: الزرار بيقول "أكمل من" وبيكمّل من مكانه
  const resumeSec = useProgressTime(r.id);
  const fav = useFavorites();
  const act = usePlayerActions(r);
  // الحفظ بدون نت بيتعرف على الجهاز بس: يظهر بعد التحميل عشان السيرفر والمتصفح يرسموا نفس الحاجة
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const category = getCategory(r.category);
  const isCurrent = p.current?.id === r.id;
  const playingNow = isCurrent && p.isPlaying;
  const favorite = fav.isFavorite(r.id);
  const number = r.surah ?? r.night;
  const surahs = surahsMentioned(r);

  const place = r.category === "fard" || r.category === "taraweeh" ? t("المسجد الحرام") : "";
  const tile = "flex h-14 w-14 items-center justify-center rounded-2xl border border-line-strong bg-surface/70 text-text transition-colors hover:border-gold/50 hover:text-gold dark:border-white/15 dark:bg-white/[0.06] dark:text-[#F4EEE1] dark:hover:border-[#E7CD94]/50 dark:hover:text-[#E7CD94]";

  return (
    <div className="flex flex-col gap-6">
      {/* بشكل صفحة الفيلم: الغلاف مغبّش وغامق ورا الجزء ده بعرض الشاشة كلها، وبيسيح في لون الصفحة تحت (زي الموبايل) */}
      <article className="relative text-text dark:text-[#F4EEE1]">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-10 bottom-[-7rem] left-1/2 w-screen -translate-x-1/2 overflow-hidden bg-ink [mask-image:linear-gradient(180deg,#000_70%,transparent)] [-webkit-mask-image:linear-gradient(180deg,#000_70%,transparent)] dark:bg-[#0F2A21]"
        >
          <RecordingCover recording={r} size="lg" sizes="100vw" className="absolute inset-[-10%] h-[120%] w-[120%] scale-110 opacity-45 blur-3xl saturate-150 dark:opacity-60 dark:saturate-100" />
          {/* الفاتح: طبقة بلون الورق فوق الغلاف عشان الكلام الغامق يبان، والغامق: طبقة سودا */}
          <span className="absolute inset-0 bg-gradient-to-l from-ink/90 via-ink/75 to-ink/45 ltr:bg-gradient-to-r dark:from-black/70 dark:via-black/50 dark:to-black/40" />
        </div>

        <div className="relative grid items-start gap-8 py-2 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)] lg:gap-12">
          <RecordingCover
            recording={r}
            size="lg"
            label={number != null ? toArabicDigits(number) : undefined}
            sizes="260px"
            className="aspect-square w-full rounded-3xl shadow-[0_30px_60px_-28px_rgba(15,42,33,.55)] ring-1 ring-black/5 dark:shadow-[0_30px_60px_-24px_rgba(0,0,0,.8)] dark:ring-white/10"
          />

          <div className="flex min-w-0 flex-col gap-4">
            {/* القسم فوق العنوان (مرة واحدة بس) */}
            {category && (
              <Link href={`/${category.slug}`} className="self-start text-[15px] font-semibold text-gold underline-offset-4 hover:underline dark:text-[#E7CD94]">
                {t(category.title)}
              </Link>
            )}
            <h1 className="font-display text-3xl font-bold leading-snug lg:text-[2.6rem]">{recTitle(r)}</h1>

            {/* سطر المعلومات وتحته خط */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line pb-4 text-[15px] text-muted dark:border-white/15 dark:text-[#F4EEE1]/70">
              {recSubtitle(r) && <span className="text-text dark:text-[#F4EEE1]">{recSubtitle(r)}</span>}
              {r.durationSec ? (
                <span className="inline-flex items-center gap-1.5">
                  <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                    <circle cx="12" cy="12" r="8.5" />
                    <path d="M12 7.5V12l3 2" />
                  </svg>
                  {formatDuration(r.durationSec)}
                </span>
              ) : null}
              {place && <span>{place}</span>}
            </div>

            {/* السور والمصدر: اسم وقيمة، والقيم لينكات */}
            {(surahs.length > 0 || isFromChannel(r.id)) && (
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 text-[15px]">
                {surahs.length > 0 && (
                  <>
                    <dt className="text-muted dark:text-[#F4EEE1]/60">{t("السور")}</dt>
                    <dd className="flex flex-wrap gap-x-2 gap-y-1">
                      {surahs.map((n, i) => (
                        <Link key={n} href={`/surah/${n}`} title={`${t("كل تلاوات سورة")} ${surahName(n)}`} className="font-semibold text-gold hover:underline dark:text-[#E7CD94]">
                          {surahName(n)}
                          {i < surahs.length - 1 ? "،" : ""}
                        </Link>
                      ))}
                    </dd>
                  </>
                )}
                {/* ذكر المصدر: شرط إذن صاحب القناة */}
                {isFromChannel(r.id) && (
                  <>
                    <dt className="text-muted dark:text-[#F4EEE1]/60">{t("المصدر")}</dt>
                    <dd>
                      <a href={SOURCE_CHANNEL.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-gold hover:underline dark:text-[#E7CD94]">
                        «{SOURCE_CHANNEL.name}» {t("على يوتيوب")}
                      </a>
                    </dd>
                  </>
                )}
              </dl>
            )}

            {/* الأزرار: «استمع»، والقايمة، والمفضلة */}
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => (isCurrent ? p.toggle() : p.playQueue(queue, 0, startAt || undefined))}
                disabled={!isPlayable(r)}
                className="flex h-14 min-w-[220px] items-center justify-center gap-3 rounded-2xl bg-accent px-8 text-lg font-bold text-accent-ink shadow-glow transition-colors hover:bg-accent-hover disabled:opacity-40 disabled:shadow-none"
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
              {/* القايمة اللي بتفتح من الزرار بألوان الموقع العادية، مش ألوان الجزء الغامق */}
              <div className="text-text">
                <AddToPlaylist recording={r} buttonClassName={tile} />
              </div>
              <button
                type="button"
                onClick={() => fav.toggle(r.id)}
                aria-pressed={favorite}
                aria-label={favorite ? t("إزالة من المفضلة") : t("إضافة إلى المفضلة")}
                title={favorite ? t("إزالة من المفضلة") : t("إضافة إلى المفضلة")}
                className={`${tile} ${favorite ? "!text-[#E5636B]" : ""}`}
              >
                <HeartIcon filled={favorite} className="h-6 w-6" />
              </button>
              {/* الحفظ للاستماع بدون إنترنت: أيقونة جنب المفضلة، وصح لما تتحفظ، ونسبة وهي بتتحفظ */}
              {mounted && act.canOffline && (
                <button
                  type="button"
                  onClick={act.toggleOffline}
                  disabled={act.saving !== null}
                  aria-label={act.saved ? t("محفوظة للاستماع بدون إنترنت") : t("حفظ للاستماع بدون إنترنت")}
                  title={act.saved ? t("محفوظة للاستماع بدون إنترنت") : t("حفظ للاستماع بدون إنترنت")}
                  className={`${tile} ${act.saved ? "!text-gold dark:!text-[#E7CD94]" : ""}`}
                >
                  {act.saving !== null ? (
                    <span className="text-xs font-bold tabular-nums">{`${toArabicDigits(Math.round(act.saving))}${t("٪")}`}</span>
                  ) : (
                    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      {act.saved ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />}
                    </svg>
                  )}
                </button>
              )}
            </div>
            {/* البلاغ هنا تحت الأزرار، ونافذته بألوان الموقع العادية */}
            <div className="text-text">
              <ReportProblem
                id={r.id}
                category={r.category}
                position={() => (isCurrent ? p.currentTime : resumeSec ?? 0)}
                buttonClassName="inline-flex min-h-11 items-center gap-2 self-start text-sm text-muted underline-offset-4 transition-colors hover:text-text hover:underline dark:text-[#F4EEE1]/65 dark:hover:text-[#F4EEE1] disabled:no-underline disabled:opacity-70"
              />
            </div>
          </div>
        </div>
      </article>

      <div className="relative flex flex-col gap-4 pt-6">
        <ShareBox id={r.id} title={recTitle(r)} sub={recSubtitle(r) || undefined} path={`/${r.category}/${r.id}`} />
      </div>
    </div>
  );
}
