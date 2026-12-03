"use client";

import { useEffect, useState } from "react";
import { useL } from "@/lib/i18n/client";
import { CONTINUE_EVENT, dismissContinue } from "@/lib/sync/client";
import type { SyncNow } from "@/lib/sync/data";
import { usePlayer } from "./PlayerProvider";
import { DevicesIcon } from "./icons";

/**
 * «كمّل من حيث وقفت»: لو آخر تلاوة اتسمعت على جهاز تاني مربوط، بيظهر كارت فوق المشغّل.
 * «كمّل» بيشغّلها من نفس الثانية، و✕ بيقفله للتلاوة دي بس.
 */
export function ContinueCard() {
  const { t, toArabicDigits: ar, en, recTitle } = useL();
  const p = usePlayer();
  const [now, setNow] = useState<SyncNow | null>(null);

  useEffect(() => {
    const on = (e: Event) => setNow((e as CustomEvent<SyncNow>).detail);
    window.addEventListener(CONTINUE_EVENT, on);
    return () => window.removeEventListener(CONTINUE_EVENT, on);
  }, []);

  // الزائر بدأ يسمع حاجة: مش محتاجين نسأله
  useEffect(() => {
    if (now && p.isPlaying) setNow(null);
  }, [p.isPlaying, now]);

  if (!now) return null;
  const mmss = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    const two = (n: number) => ar(n).padStart(2, ar(0));
    return h ? `${ar(h)}:${two(m)}:${two(sec)}` : `${ar(m)}:${two(sec)}`;
  };
  const close = () => {
    dismissContinue(now.at);
    setNow(null);
  };

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(var(--tabbar)+5.5rem)] z-[45] flex items-center gap-3 rounded-[20px] bg-deep p-3.5 text-[#F6F1E6] shadow-float sm:inset-x-auto sm:start-6 sm:w-[440px] sm:p-4 xl:bottom-28"
    >
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald text-[#E7CD94]">
        <DevicesIcon className="h-[22px] w-[22px]" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-xs font-semibold text-[#E7CD94]">{t("كنت بتسمع على جهازك التاني")}</span>
        <b className="truncate text-[15px] font-semibold">{recTitle(now.rec)}</b>
        <span className="text-xs opacity-70">
          {t("وقفت عند {t} من {d}", { t: mmss(now.t), d: mmss(now.d) })}
        </span>
      </span>
      <button
        type="button"
        onClick={() => {
          p.playQueue([now.rec], 0, now.t);
          close();
        }}
        className="min-h-10 shrink-0 rounded-full bg-[#E7CD94] px-4 text-sm font-semibold text-[#1A1408] hover:bg-[#F3E2B8]"
      >
        {t("كمّل")}
      </button>
      <button type="button" onClick={close} aria-label={t("إغلاق")} className={`absolute top-1.5 ${en ? "right-2.5" : "left-2.5"} p-1 text-sm opacity-60 hover:opacity-100`}>
        ✕
      </button>
    </div>
  );
}
