"use client";

import { useL } from "@/lib/i18n/client";
import type { Recording } from "@/types";
import { usePlayer } from "./PlayerProvider";
import { PauseIcon, PlayIcon } from "./icons";

/** زرار «اسمع آخر صلاة للشيخ» فوق صفحة الجدول: اللي جاي يسأل «إمتى» يقدر يسمع على طول */
export function PlayLatest({ recording }: { recording: Recording }) {
  const { t, recTitle } = useL();
  const p = usePlayer();
  const isCurrent = p.current?.id === recording.id;
  const playingNow = isCurrent && p.isPlaying;
  return (
    <button
      type="button"
      onClick={() => (isCurrent ? p.toggle() : p.playQueue([recording], 0))}
      className="flex min-h-12 items-center gap-3 self-start rounded-full bg-accent py-1.5 pe-6 ps-1.5 text-start text-accent-ink transition-colors hover:bg-accent-hover"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-ink text-accent">
        {playingNow ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-[15px] font-semibold">{playingNow ? t("إيقاف") : t("اسمع آخر صلاة للشيخ")}</span>
        <span className="truncate text-xs opacity-80">{recTitle(recording)}</span>
      </span>
    </button>
  );
}
