"use client";

import { useMemo, useState } from "react";
import { useL } from "@/lib/i18n/client";
import { newestAdded } from "@/lib/sort";
import type { LectureType, Recording } from "@/types";
import { usePlayer } from "../PlayerProvider";
import { useLongPress, useRecordingMenu } from "../RecordingMenu";
import { RecordingCover } from "../RecordingCover";
import { PauseIcon, PlayIcon } from "../icons";

const NEW_DAYS = 14;

/**
 * الخطب والدروس، والنادرة على الموبايل: الأحدث فوق.
 * - الخطب والدروس: كبسولات «الكل / خطب / دروس».
 * - النادرة: آخر تلاوة اتضافت في كارت كبير، والباقي صفوف عادية (مفيش تصنيفات).
 */
export function ListBrowser({ items, kind }: { items: Recording[]; kind: "lectures" | "rare" }) {
  const { t, lang, toArabicDigits, recTitle, recSubtitle, formatDuration, formatDate } = useL();
  const player = usePlayer();
  const menu = useRecordingMenu();
  const longPress = useLongPress();
  const [type, setType] = useState<LectureType | null>(null);
  const sorted = useMemo(() => newestAdded(items), [items]);
  const types = useMemo(() => Array.from(new Set(items.map((r) => r.lectureType).filter(Boolean))) as LectureType[], [items]);
  const list = useMemo(() => (type ? sorted.filter((r) => r.lectureType === type) : sorted), [sorted, type]);

  const featured = kind === "rare" ? list[0] : undefined;
  const rows = featured ? list.slice(1) : list;
  const now = Date.now();
  const isNew = (r: Recording) => !!r.addedAt && now - new Date(r.addedAt).getTime() < NEW_DAYS * 864e5;

  const play = (i: number) => {
    const r = list[i];
    if (player.current?.id === r.id) player.toggle();
    else player.playQueue(list, i);
  };
  const countLabel = lang === "en" ? `${list.length} ${list.length === 1 ? "recitation" : "recitations"}` : `${toArabicDigits(list.length)} ${list.length >= 3 && list.length <= 10 ? "تلاوات" : "تلاوة"}`;

  return (
    <div className="flex flex-col gap-4">
      {kind === "lectures" && types.length > 1 && (
        <div role="group" aria-label={t("النوع")} className="flex gap-2">
          {([null, ...types] as (LectureType | null)[]).map((v) => {
            const on = v === type;
            return (
              <button
                key={v ?? "all"}
                type="button"
                onClick={() => setType(v)}
                aria-pressed={on}
                className={`h-9 rounded-full px-4 text-[13px] font-semibold ${on ? "bg-text text-ink" : "border border-line"}`}
              >
                {v === null ? t("الكل") : v === "khutbah" ? t("خطبة جمعة") : t("درس ديني")}
              </button>
            );
          })}
        </div>
      )}

      {kind === "rare" && <span className="text-[13px] text-muted">{countLabel}</span>}

      {featured && (
        <button
          type="button"
          onClick={() => play(0)}
          {...longPress(() => menu.open(featured))}
          className="relative flex h-[190px] flex-col justify-end gap-1 overflow-hidden rounded-[26px] bg-gradient-to-br from-[#7A2B45] via-[#5A1F33] to-[#2A0E18] p-[18px] text-start text-[#F4EEE1] shadow-float"
        >
          <span aria-hidden className="pattern-stars absolute inset-0 opacity-10" />
          <span className="relative text-[11px] font-semibold text-[#E7CD94]">{t("أُضيفت حديثًا")}</span>
          <span className="relative font-display text-[30px] font-bold leading-tight">{recTitle(featured)}</span>
          {recSubtitle(featured) && <span className="relative line-clamp-1 text-xs text-[#F4EEE1]/75">{recSubtitle(featured)}</span>}
          <span className="absolute bottom-[18px] end-[18px] grid h-[52px] w-[52px] place-items-center rounded-full bg-[#E7CD94] text-[#2A0E18]">
            {player.current?.id === featured.id && player.isPlaying ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
          </span>
        </button>
      )}

      {list.length === 0 && <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">{t("لا توجد تسجيلات هنا بعد.")}</p>}

      {menu.node}
      <ul className="flex flex-col">
        {rows.map((r) => {
          const i = list.indexOf(r);
          const current = player.current?.id === r.id;
          const playing = current && player.isPlaying;
          const meta = [kind === "lectures" && r.date ? formatDate(r.date) : recSubtitle(r), formatDuration(r.durationSec)].filter(Boolean).join(" · ");
          return (
            <li key={r.id} className="border-b border-line last:border-0">
              <button type="button" onClick={() => play(i)} {...longPress(() => menu.open(r))} className="flex w-full items-center gap-3 py-2.5 text-start select-none [-webkit-touch-callout:none]">
                <RecordingCover recording={r} className="h-14 w-14 flex-none rounded-[14px]" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1.5">
                    <span className={`truncate text-[15px] font-bold leading-6 ${current ? "text-gold-soft" : ""}`}>{recTitle(r)}</span>
                    {isNew(r) && <span className="flex-none rounded-full bg-accent px-2 text-[10px] font-bold text-[#fff] dark:text-accent-ink">{t("جديدة")}</span>}
                  </span>
                  <span className="truncate text-xs text-muted">{meta}</span>
                </span>
                <span className={`grid h-[38px] w-[38px] flex-none place-items-center rounded-full border ${current ? "border-accent bg-accent text-[#fff] dark:text-accent-ink" : "border-line-strong"}`}>
                  {playing ? <PauseIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
