"use client";

import Link from "@/lib/i18n/nav";
import { useMemo } from "react";
import { useSessionState } from "@/lib/useSessionState";
import { useL } from "@/lib/i18n/client";
import { useInProgress } from "@/lib/useProgress";
import type { Recording } from "@/types";
import { usePlayer } from "../PlayerProvider";
import { useLongPress, useRecordingMenu } from "../RecordingMenu";
import { PauseIcon, PlayIcon } from "../icons";

/** أطوال ثابتة لموجات الصوت في كارت «كمّل» (شكل بس، مش من الملف) */
const WAVE = [10, 16, 22, 14, 26, 18, 30, 20, 12, 24, 28, 16, 22, 34, 18, 26, 14, 20, 30, 24, 16, 12, 22, 28, 18, 26, 20, 14, 24, 30, 16, 22, 18, 12, 26, 20, 28, 14, 22, 16];

const STAR =
  "M12 1.5 14.6 5.7 19.4 4.6 18.3 9.4 22.5 12 18.3 14.6 19.4 19.4 14.6 18.3 12 22.5 9.4 18.3 4.6 19.4 5.7 14.6 1.5 12 5.7 9.4 4.6 4.6 9.4 5.7Z";

/**
 * المصحف المرتل على الموبايل: كارت «كمّل من حيث وقفت» لآخر سورة اتسمعت ومخلصتش،
 * وبعدها شبكة السور. دوسة على سورة بتشغّل المصحف من عندها لآخره.
 */
export function MushafBrowser({ items }: { items: Recording[] }) {
  const { t, lang, toArabicDigits, surahName, formatDuration } = useL();
  const player = usePlayer();
  const menu = useRecordingMenu();
  const longPress = useLongPress();
  const versionOf = (r: Recording) => r.versionLabel ?? "المصحف المرتل";
  const versions = useMemo(() => Array.from(new Set(items.map(versionOf))), [items]);
  const [version, setVersion] = useSessionState<string | null>("yd-mushaf-version", null);
  const active = versions.length > 1 ? version ?? versions[0] : null;
  const list = useMemo(
    () => items.filter((r) => !active || versionOf(r) === active).sort((a, b) => (a.surah ?? 999) - (b.surah ?? 999)),
    [items, active],
  );

  // آخر سورة من المصحف اتسمعت ومخلصتش
  const inProgress = useInProgress(30);
  const resume = inProgress.find((e) => e.rec.category === "mushaf" && e.d > 0 && e.t < e.d - 5);
  const resumeIdx = resume ? list.findIndex((r) => r.id === resume.rec.id) : -1;
  const next = resumeIdx >= 0 ? list[resumeIdx + 1] : undefined;

  const playFrom = (i: number, at?: number) => player.playQueue(list, i, at);

  return (
    <div className="flex flex-col gap-4">
      {resume && resumeIdx >= 0 && (
        <button
          type="button"
          onClick={() => (player.current?.id === resume.rec.id ? player.toggle() : playFrom(resumeIdx, resume.t))}
          className="relative flex flex-col gap-3.5 overflow-hidden rounded-[26px] bg-gradient-to-br from-[#6A4F1C] via-[#3D2D0F] to-[#241A08] p-4 text-start text-[#F4EEE1] shadow-float"
        >
          <span aria-hidden className="pattern-stars absolute inset-0 opacity-10" />
          <span className="relative flex items-center gap-3.5">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#E7CD94]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#E7CD94] shadow-[0_0_0_3px_rgba(231,205,148,.25)]" />
                {t("كمّل من حيث وقفت")}
              </span>
              <span className="rtl:font-ruqaa text-[40px] font-bold leading-[1.15]">{resume.rec.surah ? (lang === "en" ? `Surah ${surahName(resume.rec.surah)}` : `سورة ${surahName(resume.rec.surah)}`) : resume.rec.title}</span>
            </span>
            <Ring ratio={resume.t / resume.d} playing={player.current?.id === resume.rec.id && player.isPlaying} />
          </span>
          <span className="relative flex flex-col gap-1.5">
            {/* موجات الصوت: الجزء اللي اتسمع دهبي (زي التصميم) */}
            <span aria-hidden className="flex h-[34px] items-end gap-0.5">
              {WAVE.map((h, i) => (
                <span key={i} className="flex-1 rounded-sm" style={{ height: h, background: i < Math.round((resume.t / resume.d) * WAVE.length) ? "#E7CD94" : "rgba(244,238,225,.22)" }} />
              ))}
            </span>
            <span className="flex justify-between text-[11px] tabular-nums text-[#F4EEE1]/75">
              <span>{formatDuration(resume.t)}</span>
              <span>{lang === "en" ? `${formatDuration(resume.d - resume.t)} left` : `باقي ${formatDuration(resume.d - resume.t)}`}</span>
            </span>
          </span>
          {next?.surah && (
            <span className="relative border-t border-[#E7CD94]/20 pt-2.5 text-xs text-[#F4EEE1]/75">
              {lang === "en" ? "Next: " : "بعدها: "}
              <b className="font-semibold text-[#F4EEE1]">{lang === "en" ? `Surah ${surahName(next.surah)}` : `سورة ${surahName(next.surah)}`}</b>
            </span>
          )}
        </button>
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] text-muted">{lang === "en" ? `${list.length} surahs` : `${toArabicDigits(list.length)} سورة`}</span>
        {versions.length > 1 && (
          <span role="group" aria-label={t("النسخة")} className="flex overflow-hidden rounded-full border border-line text-xs font-semibold">
            {versions.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVersion(v)}
                aria-pressed={v === active}
                className={`px-3 py-1.5 ${v === active ? "bg-accent text-[#fff] dark:text-accent-ink" : ""}`}
              >
                {t(v)}
              </button>
            ))}
          </span>
        )}
      </div>

      {menu.node}
      <ul className="grid grid-cols-3 gap-2">
        {list.map((r, i) => {
          const current = player.current?.id === r.id;
          return (
            <li key={r.id}>
              <div className={`flex h-14 w-full items-center rounded-[14px] border ${current ? "border-gold bg-surface" : "border-line bg-surface"}`}>
                {/* النجمة بتشغّل السورة (وبتبقى زرار تشغيل/إيقاف وهي شغّالة)، والاسم بيودّي لصفحتها */}
                <button
                  type="button"
                  onClick={() => (current ? player.toggle() : playFrom(i))}
                  aria-label={`${current && player.isPlaying ? t("إيقاف مؤقت") : t("تشغيل")} ${r.surah ? surahName(r.surah) : r.title}`}
                  className="relative grid h-14 w-11 flex-none place-items-center"
                >
                  <svg aria-hidden viewBox="0 0 24 24" className="absolute left-1/2 top-1/2 h-[30px] w-[30px] -translate-x-1/2 -translate-y-1/2 text-gold">
                    <path d={STAR} fill={current ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" strokeOpacity=".75" />
                  </svg>
                  {current ? (
                    <span className="relative text-accent-ink">{player.isPlaying ? <PauseIcon className="h-3 w-3" /> : <PlayIcon className="h-3 w-3" />}</span>
                  ) : (
                    <span className="relative text-[10px] font-bold text-gold-soft">{r.surah ? toArabicDigits(r.surah) : ""}</span>
                  )}
                </button>
                <Link
                  href={`/${r.category}/${r.id}`}
                  {...longPress(() => menu.open(r))}
                  className="flex h-full min-w-0 flex-1 items-center pe-2.5 text-start text-[13px] font-semibold select-none [-webkit-touch-callout:none]"
                >
                  <span className="truncate">{r.surah ? surahName(r.surah) : r.title}</span>
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Ring({ ratio, playing }: { ratio: number; playing: boolean }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative grid h-16 w-16 flex-none place-items-center">
      <svg aria-hidden viewBox="0 0 64 64" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(244,238,225,.18)" strokeWidth="3" />
        <circle cx="32" cy="32" r={r} fill="none" stroke="#E7CD94" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, ratio))} />
      </svg>
      <span className="grid h-12 w-12 place-items-center rounded-full bg-[#E7CD94] text-[#2A1E08]">
        {playing ? <PauseIcon className="h-[18px] w-[18px]" /> : <PlayIcon className="h-[18px] w-[18px]" />}
      </span>
    </span>
  );
}
