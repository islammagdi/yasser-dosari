"use client";

import { useBackClose } from "@/lib/useBackClose";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { Recording } from "@/types";
import { surahsMentioned } from "@/lib/surahIndex";
import { lockScroll } from "@/lib/scrollLock";
import { usePlaylists } from "@/lib/usePlaylists";
import { toast } from "@/lib/toast";
import { track } from "@/lib/stats/track";
import { usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import { usePlayerActions } from "./PlayerMore";
import { ReportProblem } from "./ReportProblem";

/**
 * قايمة خيارات التلاوة (موبايل): نفسها في «⋯» في صفحة التلاوة، وفي الضغطة الطويلة على أي تلاوة في القوايم.
 * زي التصميم: شغّلها بعد اللي شغّال، أضف لقايمة، روح للسورة في المصحف، انسخ اللينك، احفظها بدون نت، وبلّغ (بالأحمر).
 */
export function RecordingMenu({
  recording: r,
  onClose,
  onPage = false,
  position,
  startOnLists = false,
}: {
  recording: Recording;
  onClose: () => void;
  /** إحنا في صفحة التلاوة نفسها: من غير «افتح صفحة التلاوة» */
  onPage?: boolean;
  /** الدقيقة للإبلاغ عن مشكلة */
  position?: () => number;
  /** تفتح على «إضافة لقايمة» على طول (زرار «لقايمة» في صفحة التلاوة) */
  startOnLists?: boolean;
}) {
  const { t, en, recTitle, recSubtitle, surahName, formatDuration, toArabicDigits } = useL();
  const act = usePlayerActions(r);
  const p = usePlayer();
  const pl = usePlaylists();
  const titleId = useId();
  const [view, setView] = useState<"main" | "lists">(startOnLists ? "lists" : "main");
  const [newName, setNewName] = useState("");

  useBackClose(true, onClose);
  useEffect(() => {
    const unlock = lockScroll();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => {
      unlock();
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);

  /** إضافة/شيل من قايمة: الرسالة تحت ومعاها زرار يفتح القايمة */
  const toggleList = (id: string, name: string, has: boolean) => {
    pl.toggleItem(id, r);
    toast(has ? t("اتشالت من «{x}»", { x: name }) : t("اتضافت لـ«{x}»", { x: name }), has ? {} : { action: { label: t("افتح القايمة"), href: `/playlists/${id}` } });
  };
  const isCurrent = p.current?.id === r.id;
  const url = () => {
    const at = isCurrent && p.currentTime > 5 ? Math.floor(p.currentTime) : 0;
    return `${window.location.origin}${en ? "/en" : ""}/${r.category}/${r.id}${at ? `?t=${at}` : ""}`;
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      track({ type: "share", id: r.id });
      toast(t("اتنسخ الرابط"));
    } catch {
      /* المتصفح منع النسخ */
    }
  };
  const surahs = r.category === "mushaf" ? [] : surahsMentioned(r);
  const inLists = pl.lists.filter((l) => l.items.some((x) => x.id === r.id)).length;

  const row = "flex h-[54px] w-full items-center gap-3.5 px-1 text-start text-[15px] font-semibold leading-[21px]";
  const ico = "grid h-10 w-10 flex-none place-items-center rounded-xl bg-ink text-gold";

  return createPortal(
    <>
      <div aria-hidden onClick={onClose} className="fixed inset-0 z-[70] bg-[rgba(8,14,11,.55)]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-x-0 bottom-0 z-[71] flex max-h-[85dvh] flex-col gap-1 overflow-y-auto rounded-t-[28px] bg-raised px-[18px] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2.5 text-text shadow-float"
      >
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 flex-none rounded-full bg-fg/15" />
        <div className="mb-1.5 flex items-center gap-3 border-b border-line pb-3.5">
          <RecordingCover recording={r} className="h-[52px] w-[52px] flex-none rounded-xl" />
          <span className="flex min-w-0 flex-1 flex-col">
            {view === "lists" && <span className="text-[11px] font-semibold leading-4 text-gold-soft">{t("أضف لقايمة")}</span>}
            <h2 id={titleId} className="truncate text-[15px] font-bold leading-[21px]">
              {recTitle(r)}
            </h2>
            {(recSubtitle(r) || r.durationSec) && (
              <span className="truncate text-xs leading-4 text-muted">{[recSubtitle(r), formatDuration(r.durationSec)].filter(Boolean).join(" · ")}</span>
            )}
          </span>
          {/* قفل (وفي «أضف لقايمة» اللي جاية من القايمة الرئيسية: رجوع ليها) */}
          <button
            type="button"
            onClick={() => (view === "lists" && !startOnLists ? setView("main") : onClose())}
            aria-label={view === "lists" && !startOnLists ? t("رجوع") : t("إغلاق")}
            className="-me-2 grid h-11 w-11 flex-none place-items-center rounded-full text-muted hover:text-text"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {view === "main" ? (
          <>
            {!isCurrent && (
              <button
                type="button"
                onClick={() => {
                  p.playNext(r);
                  toast(p.current ? t("هتشتغل بعد اللي شغّال") : t("بتشتغل"));
                  onClose();
                }}
                className={row}
              >
                <span className={ico}>
                  <PlayNextIcon />
                </span>
                {t("شغّلها بعد اللي شغّال")}
              </button>
            )}
            <button type="button" onClick={() => setView("lists")} className={row}>
              <span className={ico}>
                <ListIcon />
              </span>
              <span className="flex-1">{t("أضف لقايمة")}</span>
              {inLists > 0 && <span className="text-xs text-gold">✓</span>}
            </button>
            {surahs.map((n) => (
              <Link key={n} href={`/quran/${n}`} onClick={onClose} className={row}>
                <span className={ico}>
                  <BookIcon />
                </span>
                {en ? `Go to Surah ${surahName(n)} in the Mushaf` : `روح لسورة ${surahName(n)} في المصحف`}
              </Link>
            ))}
            <button type="button" onClick={copy} className={row}>
              <span className={ico}>
                <LinkIcon />
              </span>
              {t("انسخ اللينك")}
            </button>
            {act.canOffline && (
              <button type="button" onClick={act.toggleOffline} disabled={act.saving !== null} className={row}>
                <span className={ico}>
                  <DownIcon done={act.saved} />
                </span>
                <span className="flex-1">
                  {act.saving !== null
                    ? `${toArabicDigits(Math.round(act.saving))}${t("٪")}`
                    : act.saved
                      ? t("محفوظة بدون نت (دوس للمسح)")
                      : t("احفظها بدون نت")}
                </span>
              </button>
            )}
            <ReportProblem
              id={r.id}
              category={r.category}
              position={position ?? (() => (isCurrent ? p.currentTime : 0))}
              buttonClassName={`${row} text-[#B4452F] disabled:opacity-60`}
            >
              <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-ink text-[#B4452F]">
                <FlagIcon />
              </span>
              {t("بلّغ عن مشكلة في الصوت")}
            </ReportProblem>
          </>
        ) : (
          <div className="flex flex-col gap-1">
            {pl.lists.length === 0 && <p className="py-2 text-sm text-muted">{t("لسه معندكش قوايم. اعمل واحدة من هنا.")}</p>}
            {pl.lists.map((l) => (
              <label key={l.id} className={`${row} cursor-pointer`}>
                <input type="checkbox" checked={l.items.some((x) => x.id === r.id)} onChange={() => toggleList(l.id, l.name, l.items.some((x) => x.id === r.id))} className="h-5 w-5 accent-[#CDAA62]" />
                <span className="flex-1 truncate">{l.name}</span>
              </label>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newName.trim()) return;
                const id = pl.create(newName.trim(), r);
                toast(t("اتعملت قايمة «{x}» والتلاوة فيها", { x: newName.trim() }), id ? { action: { label: t("افتحها"), href: `/playlists/${id}` } } : {});
                setNewName("");
              }}
              className="mt-1 flex gap-2"
            >
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t("اسم قايمة جديدة")}
                aria-label={t("اسم قايمة جديدة")}
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-ink px-3 text-sm"
              />
              <button type="submit" className="min-h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink">
                {t("إنشاء")}
              </button>
            </form>
          </div>
        )}
      </div>
    </>,
    document.body,
  );
}

/** قايمة الخيارات للصفحات اللي فيها تلاوات كتير: menu.open(r) بيفتحها، و{menu.node} مكانها في الصفحة */
export function useRecordingMenu() {
  const [rec, setRec] = useState<Recording | null>(null);
  const close = useCallback(() => setRec(null), []);
  return { open: setRec, node: rec ? <RecordingMenu recording={rec} onClose={close} /> : null };
}

/**
 * الضغطة الطويلة (نص ثانية) على الموبايل، وكليك يمين على الكمبيوتر.
 * بعد الضغطة الطويلة، الكليك اللي بييجي وراها مبيشغّلش التلاوة.
 */
export function useLongPress() {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const start0 = useRef({ x: 0, y: 0 });
  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return useCallback(
    (onLong: () => void) => ({
      onTouchStart: (e: React.TouchEvent) => {
        fired.current = false;
        start0.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        clear();
        timer.current = window.setTimeout(() => {
          fired.current = true;
          navigator.vibrate?.(10);
          onLong();
        }, 500);
      },
      onTouchMove: (e: React.TouchEvent) => {
        const d = Math.abs(e.touches[0].clientX - start0.current.x) + Math.abs(e.touches[0].clientY - start0.current.y);
        if (d > 10) clear();
      },
      onTouchEnd: clear,
      onTouchCancel: clear,
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault();
        clear();
        fired.current = true;
        onLong();
      },
      onClickCapture: (e: React.MouseEvent) => {
        if (fired.current) {
          e.preventDefault();
          e.stopPropagation();
          fired.current = false;
        }
      },
    }),
    [],
  );
}

const svg = { "aria-hidden": true, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const PlayNextIcon = () => (
  <svg {...svg} className="h-5 w-5">
    <path d="M3 6h11M3 11h11M3 16h6" />
    <path d="M15 13.5v7l5.5-3.5z" fill="currentColor" />
  </svg>
);
const ListIcon = () => (
  <svg {...svg} className="h-5 w-5">
    <path d="M4 6h11M4 11h11M4 16h7M17 14v6M14 17h6" />
  </svg>
);
const DownIcon = ({ done }: { done: boolean }) => (
  <svg {...svg} className="h-5 w-5">
    <circle cx="12" cy="12" r="9" />
    {done ? <path d="m8 12.5 3 3 5-6" /> : <path d="M12 7.5v8M8.5 12.5l3.5 3.5 3.5-3.5" />}
  </svg>
);
const FlagIcon = () => (
  <svg {...svg} className="h-5 w-5">
    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </svg>
);
const BookIcon = () => (
  <svg {...svg} className="h-5 w-5">
    <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z" />
    <path d="M12 6.5v13" />
  </svg>
);
const LinkIcon = () => (
  <svg {...svg} className="h-5 w-5">
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
