"use client";

import Link from "@/lib/i18n/nav";
import { useL } from "@/lib/i18n/client";
import type { Recording } from "@/types";
import { usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import { PauseIcon, PlayIcon } from "./icons";

/**
 * «آخر صلاة أمّها الشيخ» في صفحة الجدول: غلاف واسم ومدة وزرار تشغيل كبير.
 * لما الجدول فاضي هي أهم حاجة في الصفحة، ولما فيه جدول بتقعد جنب «الصلاة القادمة».
 */
export function LatestPrayerCard({ recording, label }: { recording: Recording; label: string }) {
  const { t, recTitle, recSubtitle, formatDuration } = useL();
  const p = usePlayer();
  const isCurrent = p.current?.id === recording.id;
  const playingNow = isCurrent && p.isPlaying;
  const sub = recSubtitle(recording);
  const play = () => (isCurrent ? p.toggle() : p.playQueue([recording], 0));
  return (
    <div className="flex w-full flex-col gap-2">
    {/* العنوان برّه الكارت عشان يبقى واضح إن ده «آخر صلاة» */}
    <h3 className="px-1 text-sm font-bold text-gold">{label}</h3>
    <div className="flex w-full items-center gap-4 rounded-2xl border border-line bg-ink/50 p-3 text-start sm:p-4">
      <Link href={`/${recording.category}/${recording.id}`} className="flex min-w-0 flex-1 items-center gap-4">
        <RecordingCover recording={recording} sizes="88px" className="h-[72px] w-[72px] flex-none rounded-xl sm:h-[88px] sm:w-[88px]" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="line-clamp-2 text-[15px] leading-6 sm:text-base">{recTitle(recording)}</b>
          <span className="truncate text-xs text-muted">{[sub, formatDuration(recording.durationSec)].filter(Boolean).join(" · ")}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={play}
        aria-label={`${playingNow ? t("إيقاف") : t("تشغيل")}: ${recTitle(recording)}`}
        className="grid h-14 w-14 flex-none place-items-center rounded-full bg-accent text-accent-ink shadow-float transition-colors hover:bg-accent-hover"
      >
        {playingNow ? <PauseIcon className="h-6 w-6" /> : <PlayIcon className="h-6 w-6" />}
      </button>
    </div>
    </div>
  );
}
