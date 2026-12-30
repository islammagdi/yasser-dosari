"use client";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { Recording } from "@/types";
import { usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import type { useLongPress } from "./RecordingMenu";
import { PauseIcon, PlayIcon } from "./icons";

/**
 * صف تلاوة في القوايم الطويلة (السجل، أُضيف حديثًا): الغلاف، والعنوان، وسطر وصفي، وزرار تشغيل.
 * progress: لو لسه مخلصهاش، شريط على الغلاف و«باقي كذا»، والتشغيل بيكمّل من مكانه.
 */
export function RecordingRow({
  rec,
  queue,
  index,
  progress,
  meta,
  longPress,
  onMenu,
}: {
  rec: Recording;
  /** طابور التشغيل لو عايز اللي بعدها تشتغل لوحدها */
  queue?: Recording[];
  index?: number;
  progress?: { t: number; d: number };
  /** السطر التاني بدل الوصف والمدة */
  meta?: string;
  longPress?: ReturnType<typeof useLongPress>;
  onMenu?: (r: Recording) => void;
}) {
  const { t, en, recTitle, recSubtitle, formatDuration } = useL();
  const player = usePlayer();
  const cur = player.current?.id === rec.id;
  const playing = cur && player.isPlaying;
  const sub = progress
    ? en
      ? `${formatDuration(progress.d - progress.t)} left`
      : `باقي ${formatDuration(progress.d - progress.t)}`
    : (meta ?? [recSubtitle(rec), rec.durationSec ? formatDuration(rec.durationSec) : ""].filter(Boolean).join(" · "));
  const play = () => {
    if (cur) return player.toggle();
    if (queue && index != null && !progress) return player.playQueue(queue, index);
    player.playQueue([rec], 0, progress?.t);
  };
  return (
    <li className="flex items-center gap-3 py-2" {...(longPress && onMenu ? longPress(() => onMenu(rec)) : {})}>
      <span className="relative flex-none overflow-hidden rounded-xl">
        <RecordingCover recording={rec} sizes="56px" className="h-14 w-14" />
        {progress && (
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-black/40">
            <span className="absolute inset-y-0 start-0 bg-[#E7CD94]" style={{ width: `${Math.min(100, (progress.t / progress.d) * 100)}%` }} />
          </span>
        )}
      </span>
      <Link href={`/${rec.category}/${rec.id}`} className="flex min-w-0 flex-1 select-none flex-col [-webkit-touch-callout:none]">
        <span className={`truncate text-[15px] font-semibold leading-[21px] ${cur ? "text-gold-soft" : ""}`}>{recTitle(rec)}</span>
        {sub && <span className={`truncate text-xs leading-5 ${progress ? "text-gold-soft" : "text-muted"}`}>{sub}</span>}
      </Link>
      <button
        type="button"
        onClick={play}
        aria-label={`${playing ? t("إيقاف") : progress ? t("كمّل") : t("تشغيل")} ${recTitle(rec)}`}
        className={`grid h-10 w-10 flex-none place-items-center rounded-full border ${cur ? "border-accent bg-accent text-[#fff] dark:text-accent-ink" : "border-line"}`}
      >
        {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
      </button>
    </li>
  );
}
