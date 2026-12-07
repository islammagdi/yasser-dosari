"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import type { Recording } from "@/types";
import { surahsMentioned } from "@/lib/surahIndex";
import { lockScroll } from "@/lib/scrollLock";
import { usePlaylists } from "@/lib/usePlaylists";
import { track } from "@/lib/stats/track";
import { usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import { SaveOffline } from "./SaveOffline";
import { ReportProblem } from "./ReportProblem";

/**
 * قايمة خيارات التلاوة (موبايل): نفسها في «⋯» في صفحة التلاوة، وفي الضغطة الطويلة على أي تلاوة في القوايم.
 * شغّلها بعد اللي شغّال، أضف لقايمة، صفحة التلاوة، سور التلاوة، انسخ الرابط، الحفظ بدون نت، والإبلاغ.
 */
export function RecordingMenu({
  recording: r,
  onClose,
  onPage = false,
  position,
}: {
  recording: Recording;
  onClose: () => void;
  /** إحنا في صفحة التلاوة نفسها: من غير «افتح صفحة التلاوة» */
  onPage?: boolean;
  /** الدقيقة للإبلاغ عن مشكلة */
  position?: () => number;
}) {
  const { t, en, recTitle, recSubtitle, surahName } = useL();
  const p = usePlayer();
  const pl = usePlaylists();
  const titleId = useId();
  const [view, setView] = useState<"main" | "lists">("main");
  const [note, setNote] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  useEffect(() => {
    const unlock = lockScroll();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => {
      unlock();
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);

  const flash = (msg: string, close = false) => {
    setNote(msg);
    window.setTimeout(() => (close ? onClose() : setNote(null)), 1200);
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
      flash(t("اتنسخ الرابط"));
    } catch {
      /* المتصفح منع النسخ */
    }
  };
  const surahs = r.category === "mushaf" ? [] : surahsMentioned(r);
  const inLists = pl.lists.filter((l) => l.items.some((x) => x.id === r.id)).length;

  const row = "flex min-h-[52px] w-full items-center gap-3.5 text-start text-[15px] font-semibold";
  const ico = "grid h-10 w-10 flex-none place-items-center rounded-xl bg-ink text-gold";

  return createPortal(
    <>
      <div aria-hidden onClick={onClose} className="fixed inset-0 z-[70] bg-black/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-x-0 bottom-0 z-[71] flex max-h-[85dvh] flex-col gap-1 overflow-y-auto rounded-t-[28px] bg-raised px-[18px] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2.5 text-text shadow-float"
      >
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 flex-none rounded-full bg-fg/15" />
        <div className="mb-1.5 flex items-center gap-3 border-b border-line pb-3.5">
          <RecordingCover recording={r} className="h-12 w-12 flex-none rounded-xl" />
          <span className="flex min-w-0 flex-col">
            <h2 id={titleId} className="line-clamp-2 text-[15px] font-bold">
              {recTitle(r)}
            </h2>
            {recSubtitle(r) && <span className="truncate text-xs text-muted">{recSubtitle(r)}</span>}
          </span>
        </div>

        {note && <p role="status" className="py-1 text-sm font-semibold text-gold-soft">{note}</p>}

        {view === "main" ? (
          <>
            {!isCurrent && (
              <button
                type="button"
                onClick={() => {
                  p.playNext(r);
                  flash(p.current ? t("هتشتغل بعد اللي شغّال") : t("بتشتغل"), true);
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
              <span className="flex-1">{t("إضافة لقايمة تشغيل")}</span>
              {inLists > 0 && <span className="text-xs text-gold">✓</span>}
            </button>
            {!onPage && (
              <Link href={`/${r.category}/${r.id}`} onClick={onClose} className={row}>
                <span className={ico}>
                  <OpenIcon />
                </span>
                {t("صفحة التلاوة")}
              </Link>
            )}
            {surahs.map((n) => (
              <Link key={n} href={`/surah/${n}`} onClick={onClose} className={row}>
                <span className={ico}>
                  <BookIcon />
                </span>
                {en ? `All recitations of Surah ${surahName(n)}` : `كل تلاوات سورة ${surahName(n)}`}
              </Link>
            ))}
            <button type="button" onClick={copy} className={row}>
              <span className={ico}>
                <LinkIcon />
              </span>
              {t("انسخ الرابط")}
            </button>
            <div className="py-2">
              <SaveOffline recording={r} />
            </div>
            <div className="py-1">
              <ReportProblem id={r.id} category={r.category} position={position ?? (() => (isCurrent ? p.currentTime : 0))} />
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-1">
            <button type="button" onClick={() => setView("main")} className="flex min-h-11 items-center text-sm font-semibold text-gold-soft">
              {t("← رجوع")}
            </button>
            {pl.lists.length === 0 && <p className="py-2 text-sm text-muted">{t("لسه معندكش قوايم. اعمل واحدة من هنا.")}</p>}
            {pl.lists.map((l) => (
              <label key={l.id} className={`${row} cursor-pointer`}>
                <input type="checkbox" checked={l.items.some((x) => x.id === r.id)} onChange={() => pl.toggleItem(l.id, r)} className="h-5 w-5 accent-[#CDAA62]" />
                <span className="flex-1 truncate">{l.name}</span>
              </label>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newName.trim()) return;
                pl.create(newName.trim(), r);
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
const OpenIcon = () => (
  <svg {...svg} className="h-5 w-5">
    <path d="M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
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
