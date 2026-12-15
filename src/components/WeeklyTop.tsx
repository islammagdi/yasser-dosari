"use client";

import { useL } from "@/lib/i18n/client";
import { useEffect, useState } from "react";
import type { Recording } from "@/types";
import { useFavorites } from "@/lib/useFavorites";
import { usePlayer } from "./PlayerProvider";
import { RecordingCard } from "./RecordingCard";
import { PlayIcon } from "./icons";

/** يوم الخميس بتوقيت مكة، من أوله لآخره */
function isThursdayMakkah(d: Date): boolean {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "Asia/Riyadh" }).format(d) === "Thu";
}

/**
 * «الأكثر استماعًا هذا الأسبوع»: بيظهر يوم الخميس بس، وبيجيب الترتيب من إحصائيات التشغيل وقتها.
 * باقي الأسبوع مبيعملش أي طلب.
 */
export function WeeklyTop() {
  const { t, toArabicDigits } = useL();
  const p = usePlayer();
  const fav = useFavorites();
  const [items, setItems] = useState<{ recording: Recording; plays: number }[]>([]);

  useEffect(() => {
    if (!isThursdayMakkah(new Date())) return;
    let alive = true;
    fetch("/api/top-week")
      .then((r) => r.json())
      .then((d: { items?: { recording: Recording; plays: number }[] }) => alive && setItems(d.items ?? []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (items.length < 3) return null;
  const queue = items.map((x) => x.recording);

  return (
    <section aria-labelledby="weekly-top-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-gold">{t("كل خميس")}</p>
          <h2 id="weekly-top-title" className="font-display text-3xl font-bold sm:text-4xl">
            {t("الأكثر استماعًا هذا الأسبوع")}
          </h2>
          <p className="text-muted">{t("التلاوات اللي زوار الموقع سمعوها أكتر في آخر ٧ أيام.")}</p>
        </div>
        <button
          type="button"
          onClick={() => p.playQueue(queue, 0)}
          className="flex min-h-11 items-center gap-2 rounded-full bg-accent pe-5 ps-2 text-[15px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-ink text-accent">
            <PlayIcon className="h-4 w-4" />
          </span>
          {t("شغّل الكل")}
        </button>
      </div>
      <ul className="grid grid-cols-1 gap-1 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {items.map((x, i) => (
          <RecordingCard
            key={x.recording.id}
            recording={x.recording}
            position={i + 1}
            badge={t("{n} استماع", { n: toArabicDigits(x.plays) })}
            isCurrent={p.current?.id === x.recording.id}
            isPlaying={p.isPlaying}
            onPlay={() => p.playQueue(queue, i)}
            favorite={fav.isFavorite(x.recording.id)}
            onToggleFavorite={() => fav.toggle(x.recording.id)}
            row
          />
        ))}
      </ul>
    </section>
  );
}
