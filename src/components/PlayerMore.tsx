"use client";

import { shareUrl } from "@/lib/site";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { useEffect, useRef, useState } from "react";
import type { Recording } from "@/types";
import { getCategory } from "@/lib/playerLabels";
import { canSaveOffline, removeOffline, saveOffline, useOffline } from "@/lib/offline";
import { usePlaylists } from "@/lib/usePlaylists";
import { SLEEP_OPTIONS, usePlayer } from "./PlayerProvider";
import { ReportProblem } from "./ReportProblem";
import { RecordingCover } from "./RecordingCover";

/** المشاركة والتحميل من غير نت: مشتركين بين المشغّل الكبير وشريط الديسكتوب */
export function usePlayerActions(r: Recording | null) {
  const { t, recTitle, en } = useL();
  const off = useOffline();
  const [saving, setSaving] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const saved = !!r && off.isSaved(r.id);

  const flash = (msg: string) => {
    setNote(msg);
    window.setTimeout(() => setNote(""), 2200);
  };

  const toggleOffline = async () => {
    if (!r) return;
    if (saved) return removeOffline(r.id);
    setSaving(0);
    try {
      await saveOffline(r, (pct) => setSaving(pct));
      flash(t("اتحفظت على جهازك"));
    } catch {
      flash(t("تعذّر الحفظ دلوقتي"));
    } finally {
      setSaving(null);
    }
  };

  const share = async () => {
    if (!r) return;
    const url = shareUrl(`${window.location.origin}${en ? "/en" : ""}/${r.category}/${r.id}`);
    const title = recTitle(r);
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        flash(t("اتنسخ الرابط"));
      }
    } catch {
      /* المستخدم قفل نافذة المشاركة */
    }
  };

  return { share, toggleOffline, saved, saving, note, canOffline: !!r && canSaveOffline(r) };
}

export const ShareIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
    <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
  </svg>
);

export const DownloadIcon = ({ done, className = "h-5 w-5" }: { done?: boolean; className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {done ? <path d="M5 12l5 5L20 7" /> : <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />}
  </svg>
);

export const RepeatIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 2l4 4-4 4" />
    <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
    <path d="M7 22l-4-4 4-4" />
    <path d="M21 13v1a4 4 0 0 1-4 4H3" />
  </svg>
);

export const MoreIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="currentColor">
    <circle cx="12" cy="5" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="12" cy="19" r="1.8" />
  </svg>
);

/**
 * زرار ⋮ في المشغّل (زي أنغامي): التكرار، والإضافة لقايمة تشغيل، وصفحة التلاوة والقسم.
 * التايمر والتالي ليهم أزرار في المشغّل نفسه، فمش بيتكرروا هنا.
 * sheet: لوحة من تحت (المشغّل الكبير). popover: قايمة صغيرة لفوق (شريط الديسكتوب).
 */
export function PlayerMenu({
  variant,
  onNavigate,
  className = "",
}: {
  variant: "sheet" | "popover";
  /** قبل الانتقال لصفحة (عشان المشغّل الكبير يقفل) */
  onNavigate?: () => void;
  className?: string;
}) {
  const { t, recTitle, toArabicDigits, formatDuration, en } = useL();
  const p = usePlayer();
  const pl = usePlaylists();
  const r = p.current;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"main" | "playlists" | "sleep">("main");
  const [copied, setCopied] = useState(false);
  const [newName, setNewName] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  useEffect(() => {
    if (open) setView("main");
  }, [open]);

  if (!r) return null;
  const repeating = p.repeat > 0;
  const go = () => {
    setOpen(false);
    onNavigate?.();
  };
  const row = "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start text-[15px] transition-colors hover:bg-fg/5";
  // الموبايل (sheet): صفوف التصميم ٥٤px بأيقونة في مربع
  const srow = "flex h-[54px] w-full items-center gap-3.5 px-1 text-start text-[15px] font-semibold leading-[21px]";
  const sico = "grid h-10 w-10 flex-none place-items-center rounded-xl bg-ink text-gold";
  const inLists = pl.lists.filter((l) => l.items.some((x) => x.id === r.id)).length;

  const panel = (
    <div
      role="menu"
      className={
        variant === "sheet"
          ? "fixed inset-x-0 bottom-0 z-[70] max-h-[85dvh] overflow-y-auto rounded-t-[28px] bg-raised px-[18px] pb-[calc(1.75rem+env(safe-area-inset-bottom))] pt-2.5 text-text shadow-float"
          : "absolute bottom-full end-0 z-50 mb-3 max-h-[70vh] w-72 overflow-y-auto rounded-2xl border border-fg/10 bg-raised p-2 shadow-float"
      }
    >
      {variant === "sheet" && (
        <>
          <span aria-hidden className="mx-auto mb-3.5 block h-[5px] w-10 rounded-full bg-fg/15" />
          <div className="mb-1.5 flex items-center gap-3 border-b border-line pb-3.5">
            <RecordingCover recording={r} sizes="52px" className="h-[52px] w-[52px] shrink-0 rounded-xl" />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-[15px] font-bold leading-[21px]">{recTitle(r)}</span>
              <span className="truncate text-xs leading-4 text-muted">
                {p.isPlaying ? t("بتسمع دلوقتي") : t("متوقفة")} · {formatDuration(p.currentTime) || t("٠:٠٠")} {t("من")} {formatDuration(p.duration) || t("٠:٠٠")}
              </span>
            </div>
          </div>
        </>
      )}

      {view === "main" && variant === "sheet" && (
        <>
          <Link href={`/${r.category}/${r.id}`} role="menuitem" onClick={go} className={srow}>
            <span className={sico}>
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
              </svg>
            </span>
            {t("افتح صفحة التلاوة")}
          </Link>
          <button type="button" role="menuitem" onClick={() => setView("playlists")} className={srow}>
            <span className={sico}>
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M4 6h11M4 11h11M4 16h7M17 14v6M14 17h6" />
              </svg>
            </span>
            <span className="flex-1">{t("أضف لقايمة")}</span>
            {inLists > 0 && <span className="text-xs text-gold">✓</span>}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${window.location.origin}${en ? "/en" : ""}/${r.category}/${r.id}`);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              } catch {
                /* المتصفح منع النسخ */
              }
            }}
            className={srow}
          >
            <span className={sico}>
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
                <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
              </svg>
            </span>
            {copied ? t("اتنسخ") : t("انسخ اللينك")}
          </button>
          <button type="button" role="menuitem" onClick={() => p.setRate(SPEEDS[(SPEEDS.indexOf(p.rate) + 1) % SPEEDS.length] ?? 1)} className={srow}>
            <span className={sico}>
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M4 17a8 8 0 1 1 16 0" />
                <path d="m12 15 4-5" />
              </svg>
            </span>
            <span className="flex-1">{t("السرعة")}</span>
            <span className="text-[13px] font-normal tabular-nums text-muted">{toArabicDigits(p.rate)}×</span>
          </button>
          <button type="button" role="menuitem" onClick={() => setView("sleep")} className={srow}>
            <span className={sico}>
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="13" r="8" />
                <path d="M12 9v4l2.5 2.5M9.5 2.5h5" />
              </svg>
            </span>
            <span className="flex-1">{t("مؤقّت النوم")}</span>
            <span className="text-[13px] font-normal text-muted">{p.sleep ? t("شغال") : t("مقفول")}</span>
          </button>
          <ReportProblem id={r.id} category={r.category} position={() => p.currentTime} buttonClassName={`${srow} text-[#B4452F] disabled:opacity-60`}>
            <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-ink text-[#B4452F]">
              <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
              </svg>
            </span>
            {t("بلّغ عن مشكلة في الصوت")}
          </ReportProblem>
        </>
      )}

      {view === "sleep" && (
        <div className="flex flex-col gap-1">
          <button type="button" onClick={() => setView("main")} className="flex min-h-10 items-center text-sm font-semibold text-gold-soft">
            {t("← رجوع")}
          </button>
          {SLEEP_OPTIONS.map((o) => (
            <button
              key={String(o.value)}
              type="button"
              onClick={() => {
                p.setSleepTimer(o.value);
                setOpen(false);
              }}
              className="flex min-h-12 w-full items-center rounded-xl px-1 text-start text-[15px] hover:bg-fg/5"
            >
              {t(o.label)}
            </button>
          ))}
          {p.sleep && (
            <button
              type="button"
              onClick={() => {
                p.setSleepTimer(null);
                setOpen(false);
              }}
              className="flex min-h-12 w-full items-center rounded-xl border-t border-line px-1 text-start text-[15px] text-gold-soft"
            >
              {t("إلغاء التايمر")}
            </button>
          )}
        </div>
      )}

      {view === "main" && variant === "popover" && (
        <>
          <button type="button" role="menuitem" onClick={() => setView("playlists")} className={row}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 6h11M4 11h11M4 16h7M17 13v6M14 16h6" />
            </svg>
            <span className="flex-1">{t("إضافة لقايمة تشغيل")}</span>
            {inLists > 0 && <span className="text-xs text-gold">{t("في")} {toArabicDigits(inLists)}</span>}
          </button>
          <div className="my-1 h-px bg-fg/10" />
          <Link href={`/${r.category}/${r.id}`} role="menuitem" onClick={go} className={row}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path className="unflip-ltr" d="M9 18l6-6-6-6" transform="translate(24 0) scale(-1 1)" />
            </svg>
            
            {t("صفحة التلاوة")}
          </Link>
          <Link href={`/${r.category}`} role="menuitem" onClick={go} className={row}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="4" width="16" height="16" rx="3" />
              <path d="M8 9h8M8 13h8M8 17h5" />
            </svg>
            
            {t("قسم")} {getCategory(r.category)}
          </Link>
        </>
      )}

      {view === "playlists" && (
        <div className="flex flex-col gap-1">
          <button type="button" onClick={() => setView("main")} className="flex min-h-10 items-center gap-2 px-3 text-sm text-muted hover:text-text">
            
            {t("← رجوع")}
          </button>
          {pl.lists.length === 0 && <p className="px-3 py-2 text-sm text-muted">{t("لسه معندكش قوايم. اعمل واحدة من هنا.")}</p>}
          {pl.lists.map((l) => {
            const has = l.items.some((x) => x.id === r.id);
            return (
              <label key={l.id} className={`${row} cursor-pointer`}>
                <input type="checkbox" checked={has} onChange={() => pl.toggleItem(l.id, r)} className="h-5 w-5 accent-[#CDAA62]" />
                <span className="flex-1 truncate">{l.name}</span>
              </label>
            );
          })}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              pl.create(newName.trim(), r);
              setNewName("");
            }}
            className="mt-1 flex gap-2 px-1"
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
  );

  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("المزيد")}
        className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-fg/5 hover:text-text"
      >
        <MoreIcon />
      </button>
      {open && variant === "sheet" && <div aria-hidden className="fixed inset-0 z-[69] bg-black/40" onClick={() => setOpen(false)} />}
      {open && panel}
    </div>
  );
}

/** السرعات اللي «السرعة» في قايمة المشغّل بتلف عليها */
const SPEEDS = [1, 1.25, 1.5, 2, 0.75];
