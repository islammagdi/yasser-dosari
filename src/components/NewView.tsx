"use client";

import { useL } from "@/lib/i18n/client";
import type { Recording } from "@/types";
import { EmptyState } from "./EmptyState";
import { usePlayer } from "./PlayerProvider";
import { RecordingRow } from "./RecordingRow";
import { useLongPress, useRecordingMenu } from "./RecordingMenu";
import { PlayIcon } from "./icons";

const BUCKETS = ["النهارده", "امبارح", "الأسبوع ده", "الشهر ده", "أقدم"] as const;
function bucket(iso?: string): number {
  const at = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(at)) return 4;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const day = 864e5;
  if (at >= start.getTime()) return 0;
  if (at >= start.getTime() - day) return 1;
  if (at >= start.getTime() - 6 * day) return 2;
  if (at >= start.getTime() - 29 * day) return 3;
  return 4;
}

/** صفحة «أُضيف حديثًا»: كل اللي نزل جديد مقسوم بوقت إضافته، وتشغيل الكل بالترتيب */
export function NewView({ items }: { items: Recording[] }) {
  const { t } = useL();
  const player = usePlayer();
  const menu = useRecordingMenu();
  const longPress = useLongPress();

  const groups: { title: (typeof BUCKETS)[number]; from: number; items: Recording[] }[] = [];
  items.forEach((r, i) => {
    const title = BUCKETS[bucket(r.addedAt)];
    const last = groups[groups.length - 1];
    if (last?.title === title) last.items.push(r);
    else groups.push({ title, from: i, items: [r] });
  });

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold leading-8">{t("أُضيف حديثًا")}</h1>
          <p className="text-sm leading-6 text-muted">{t("آخر التلاوات اللي نزلت على الموقع من كل الأقسام.")}</p>
        </div>
        {items.length > 1 && (
          <button
            type="button"
            onClick={() => player.playQueue(items, 0)}
            className="flex h-11 flex-none items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
          >
            <PlayIcon className="h-4 w-4" />
            {t("تشغيل الكل")}
          </button>
        )}
      </div>
      {!items.length && <EmptyState icon="recordings" title={t("مفيش تلاوات جديدة دلوقتي")} action={{ href: "/fard", label: t("تصفّح التلاوات") }} />}
      {groups.map((g) => (
        <section key={g.title} className="flex flex-col gap-1">
          <h2 className="pb-1 text-[13px] font-bold text-muted">{t(g.title)}</h2>
          <ul className="flex flex-col">
            {g.items.map((r, i) => (
              <RecordingRow key={r.id} rec={r} queue={items} index={g.from + i} longPress={longPress} onMenu={menu.open} />
            ))}
          </ul>
        </section>
      ))}
      {menu.node}
    </div>
  );
}
