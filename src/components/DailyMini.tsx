"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { Recording } from "@/types";
import { dailyFor, type DailyPeriod } from "@/lib/dailyPick";
import { makkahToday } from "@/lib/imamate";
import { usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import { PauseIcon, PlayIcon } from "./icons";

/**
 * «تلاوة اليوم» في رئيسية الموبايل: كارت صغير تحت كارت آخر صلاة، عشان ميزاحمهوش.
 * نفس اختيار لوحة الأدمن (تلاوة اليوم)، وبتتحسب في المتصفح بيوم مكة فتتغيّر لوحدها كل يوم.
 * الضغط على الكارت بيفتح التلاوة، والزرار بيشغّلها.
 */
export function DailyMini({ pool, pinned, periods }: { pool: Recording[]; pinned: Record<string, Recording>; periods?: DailyPeriod<Recording>[] }) {
  const { t, recTitle, recSubtitle, formatDuration } = useL();
  const p = usePlayer();
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(makkahToday(new Date())), []);
  const r = today ? dailyFor(today, { pinned, periods, pool })?.item : undefined;
  if (!r) return null;

  const current = p.current?.id === r.id;
  const playing = current && p.isPlaying;
  const meta = [recSubtitle(r), formatDuration(r.durationSec)].filter(Boolean).join(" · ");

  return (
    <div className="mx-4 flex items-center gap-3 rounded-[22px] border border-line bg-surface p-2.5 pe-3">
      <Link href={`/${r.category}/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <RecordingCover recording={r} sizes="56px" className="h-14 w-14 flex-none rounded-2xl" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[11px] font-semibold leading-4 text-gold">{t("تلاوة اليوم")}</span>
          <span className="truncate text-[15px] font-bold leading-6">{recTitle(r)}</span>
          {meta && <span className="truncate text-xs leading-4 text-muted">{meta}</span>}
        </span>
      </Link>
      <button
        type="button"
        onClick={() => (current ? p.toggle() : p.playQueue([r], 0))}
        aria-label={`${playing ? t("إيقاف مؤقت") : t("تشغيل")} ${recTitle(r)}`}
        className="grid h-11 w-11 flex-none place-items-center rounded-full bg-accent text-accent-ink"
      >
        {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
      </button>
    </div>
  );
}
