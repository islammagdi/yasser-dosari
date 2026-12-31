"use client";

import { useBackClose } from "@/lib/useBackClose";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Ayah, AyahTiming } from "@/lib/api/quranText";
import { useFavorites } from "@/lib/useFavorites";
import { PlayerQueue, QueueIcon } from "./PlayerQueue";
import { PlayerMenu, ShareIcon, usePlayerActions } from "./PlayerMore";
import { SLEEP_OPTIONS, usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import { useMurattalView } from "./TextOrCover";
import { HeartIcon, NextIcon, PauseIcon, PlayIcon, RetryIcon } from "./icons";
import { lockScroll } from "@/lib/scrollLock";
import { CATEGORY_COVERS, getCategory } from "@/lib/categories";
import { useCoverTint } from "@/lib/coverTint";
import { HEAT_BUCKETS, useHeat } from "@/lib/heat";

/**
 * وضع الاستماع بملء الشاشة: غلاف كبير وأزرار كبيرة، ونص الآية الحالية في سور المصحف.
 * مناسب للسواقة وكبار السن والاستماع مع العيلة. (للصوت بس؛ فيديو يوتيوب لازم يفضل ظاهر)
 */
/** مدة الطلوع والنزول (لازم تساوي duration-[420ms] في الكلاسات) */
const SHEET_MS = 420;
/** السرعات اللي زرار السرعة بيلف عليها */

export function FullscreenPlayer({ onClose }: { onClose: () => void }) {
  const { t, formatDuration, toArabicDigits, recTitle, recSubtitle } = useL();
  const p = usePlayer();
  // التسجيل مفتحش (نت أو سيرفر): الزرار الكبير بيعيد المحاولة. «لسه مش متاح» مفيش فايدة من إعادته
  const canRetry = !!p.error && p.error !== t("التسجيل ده لسه مش متاح.");
  const fav = useFavorites();
  const r = p.current;
  const [text, setText] = useState<{ surah: number; ayahs: Ayah[]; timings: AyahTiming[] } | null>(null);
  const act = usePlayerActions(r);
  const [sleepOpen, setSleepOpen] = useState(false);
  // لون الخلفية من غلاف التلاوة (زي المشغّل القديم)، ومن غير غلاف: أخضر الموقع
  const tint = useCoverTint(r ? r.imageUrl ?? CATEGORY_COVERS[r.category] : undefined);
  const sat = Math.min(tint.s, 45);
  // «الأكتر سماعًا» (زي يوتيوب): منحنى خفيف فوق الشريط، بيظهر بس لما يبقى فيه مستمعين كفاية
  const heat = useHeat(r && !r.youtubeId ? r.id : undefined);
  const heatPath = useMemo(() => (heat ? areaPath(heat) : null), [heat]);

  // حركة الطلوع والنزول: بيترسم تحت الشاشة، وفي الفريم اللي بعده بيطلع لفوق
  const sheetRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const closing = useRef(false);
  useEffect(() => {
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => setShown(true));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  // القفل: بينزل الأول، وبعد ما الحركة تخلص بيتشال فعلًا
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const requestClose = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const el = sheetRef.current;
    if (el) {
      el.style.transition = "";
      el.style.transform = "";
    }
    setShown(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => closeRef.current(), reduce ? 0 : SHEET_MS);
  }, []);

  // رجوع الموبايل بيقفل المشغّل الكبير بدل ما يرجع صفحة أو يخرج من التطبيق
  useBackClose(true, requestClose);

  // السحب لتحت بيقفل (لو الشاشة مش متسكرولة)، والسحب القصير بيرجع مكانه
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    let startY = 0, startX = 0, t0 = 0, dy = 0;
    let tracking = false, dragging = false;
    const start = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      tracking = e.touches.length === 1 && el.scrollTop <= 0 && !target.closest("input, [data-no-drag]");
      dragging = false;
      if (!tracking) return;
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      t0 = Date.now();
    };
    const move = (e: TouchEvent) => {
      if (!tracking) return;
      dy = e.touches[0].clientY - startY;
      const dx = Math.abs(e.touches[0].clientX - startX);
      if (!dragging) {
        if (dy < 0 || dx > Math.abs(dy)) { tracking = false; return; } // سكرول لفوق أو سحب بالعرض
        if (dy < 8) return;
        dragging = true;
      }
      e.preventDefault();
      el.style.transition = "none";
      el.style.transform = `translate3d(0, ${Math.max(0, dy - 8)}px, 0)`;
    };
    const end = () => {
      if (!dragging) { tracking = false; return; }
      tracking = dragging = false;
      const speed = dy / Math.max(1, Date.now() - t0); // بكسل لكل ملي ثانية
      if (dy > 140 || speed > 0.6) requestClose();
      else {
        el.style.transition = "";
        el.style.transform = "";
      }
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [requestClose]);

  // Escape بيقفل، والصفحة اللي ورا متتحركش
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && requestClose();
    document.addEventListener("keydown", esc);
    const unlockScroll = lockScroll();
    return () => {
      document.removeEventListener("keydown", esc);
      unlockScroll();
    };
  }, [requestClose]);

  // لون الخلفية من غلاف التلاوة (نفس الصورة اللي في الغلاف)

  // نص السورة وتوقيتها: لسور المصحف الصوتية بس (التوقيت متاح لتلاوة mp3quran)
  const surah = r?.category === "mushaf" && r.surah && r.audioUrl.includes("mp3quran") ? r.surah : null;
  useEffect(() => {
    if (!surah || text?.surah === surah) return;
    let alive = true;
    fetch(`/api/ayahs/${surah}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => alive && d?.ayahs && setText({ surah, ayahs: d.ayahs, timings: d.timings ?? [] }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [surah, text?.surah]);

  const [view, pickView] = useMurattalView();
  const hasText = !!text && text.surah === surah && text.timings.length > 0;
  const ms = p.currentTime * 1000;
  const current = useMemo(() => {
    if (!text || text.surah !== surah || !text.timings.length) return null;
    const t = text.timings.find((x) => ms >= x.start && ms < x.end);
    return t && t.ayah > 0 ? text.ayahs.find((a) => a.n === t.ayah) ?? null : null;
  }, [text, surah, ms]);

  // سور المصحف: صفحتين بالسحب يمين وشمال (الغلاف ونص الآية)، والنقطتين تحت بيقولوا انت فين.
  // نفس الاختيار اللي في صفحة التلاوة، فالاتنين بيفتكروا نفس الحاجة
  const pager = useRef<HTMLDivElement>(null);
  const page = hasText && view === "text" ? 1 : 0;
  const pagerReady = useRef(false);
  useEffect(() => {
    const el = pager.current;
    if (!el) return;
    el.scrollTo({ left: page * el.clientWidth, behavior: pagerReady.current ? "smooth" : "auto" });
    pagerReady.current = true;
  }, [page, hasText]);
  const pagerTimer = useRef(0);
  const onPagerScroll = () => {
    window.clearTimeout(pagerTimer.current);
    pagerTimer.current = window.setTimeout(() => {
      const el = pager.current;
      if (!el || !el.clientWidth) return;
      const i = Math.round(el.scrollLeft / el.clientWidth);
      const v = i === 1 ? "text" : "cover";
      if (v !== view) pickView(v);
    }, 120);
  };

  if (!r) return null;

  const max = p.duration || 0;
  const pct = max ? (p.currentTime / max) * 100 : 0;
  const atEnd = p.queue.indexOf(r) >= p.queue.length - 1;
  const favorite = fav.isFavorite(r.id);
  const upNext = p.queue[p.queueIndex + 1];
  const upcoming = Math.max(0, p.queue.length - p.queueIndex - 1);
  const category = getCategory(r.category);
  const source = p.radio ? t("الإذاعة") : category ? t(category.title) : "";
  const remaining = max ? Math.max(0, max - p.currentTime) : 0;
  const cb = "grid place-items-center text-[#F4EEE1] transition-opacity hover:opacity-80 disabled:opacity-30";
  const tool = "flex h-14 w-14 flex-col items-center justify-center gap-[3px] text-[10px] font-semibold text-[#F4EEE1]/85 disabled:opacity-30";

  return createPortal(
    <>
    {/* تعتيم خفيف ورا الشاشة وهي طالعة ونازلة */}
    <div
      aria-hidden
      onClick={requestClose}
      className={`fixed inset-0 z-[59] bg-black/60 transition-opacity duration-[420ms] motion-reduce:transition-none ${shown ? "opacity-100" : "pointer-events-none opacity-0"}`}
    />
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label={t("المشغّل بملء الشاشة")}
      className={`fixed inset-0 z-[60] flex h-[100dvh] flex-col overflow-hidden overscroll-contain text-[#F4EEE1] transition-transform duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform motion-reduce:transition-none ${
        shown ? "translate-y-0" : "translate-y-full"
      }`}
      style={
        {
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: "env(safe-area-inset-bottom)",
          background: `linear-gradient(180deg, hsl(${tint.h} ${sat}% 26%) 0%, hsl(${tint.h} ${sat}% 15%) 42%, #0D1512 100%)`,
        } as React.CSSProperties
      }
    >
      {/* الخلفية من لون الغلاف (فوق) لغامق (تحت)، ونقشة النجوم خفيفة */}
      <span aria-hidden className="pattern-stars pointer-events-none absolute inset-0 opacity-[0.05]" />

      {/* الغلاف مالي أعلى الشاشة بعرضها وبيسيح في الخلفية، والعنوان مكتوب على آخره (زي صفحة التلاوة).
          ولما نص الآية يظهر، الغلاف بيغمق عشان الكلام يتقري */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[min(66dvh,620px)] [mask-image:linear-gradient(180deg,#000_55%,transparent)] [-webkit-mask-image:linear-gradient(180deg,#000_55%,transparent)]">
        <RecordingCover recording={r} sizes="100vw" size="lg" className="absolute inset-0 h-full w-full" />
        <span className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/50 to-transparent" />
        <span className={`absolute inset-0 bg-black transition-opacity duration-300 ${page === 1 ? "opacity-70" : "opacity-0"}`} />
      </div>

      <div className="relative mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-5 pt-3">
        {/* فوق: تصغير، و«بتسمع من …»، و⋯ */}
        <header className="flex shrink-0 items-center justify-between">
          <button type="button" onClick={requestClose} aria-label={t("إغلاق ملء الشاشة")} className={`${cb} h-11 w-11`}>
            <svg aria-hidden viewBox="0 0 24 24" className="h-[26px] w-[26px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
          <b className="min-w-0 truncate text-center text-[13px] font-semibold leading-[18px] text-[#F4EEE1]/80">{source}</b>
          <PlayerMenu variant="sheet" onNavigate={requestClose} className="shrink-0 [&>button]:text-[#F4EEE1]" />
        </header>

        {/* النص: صفحتين بالسحب في سور المصحف، وغير كده مسافة فاضية والغلاف هو الخلفية */}
        {hasText ? (
          <div className="mt-3 flex min-h-0 flex-1 flex-col">
            <div
              ref={pager}
              dir="ltr"
              data-no-drag=""
              onScroll={onPagerScroll}
              className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <div aria-hidden className="h-full w-full flex-none snap-center" />
              <div className="flex h-full w-full flex-none snap-center flex-col overflow-y-auto overscroll-contain [mask-image:linear-gradient(180deg,transparent,#000_6%,#000_94%,transparent)]">
                {current ? (
                  <p
                    dir="rtl"
                    lang="ar"
                    key={current.n}
                    className={`rise my-auto px-1 py-3 text-center font-quran [text-shadow:0_2px_16px_rgba(0,0,0,.6)] ${current.text.length > 260 ? "text-xl leading-[2] sm:text-2xl" : current.text.length > 140 ? "text-2xl leading-[2.05] sm:text-3xl" : "text-3xl leading-[2.1] sm:text-4xl"}`}
                  >
                    {current.text} <span className="text-[#E7CD94]/80">﴿{toArabicDigits(current.n)}﴾</span>
                  </p>
                ) : (
                  <p dir="rtl" className="my-auto text-center font-quran text-2xl text-[#F4EEE1]/60">
                    {recTitle(r)}
                  </p>
                )}
              </div>
            </div>
            {/* النقطتين: الغلاف والنص، والدوسة عليهم بتنقل كمان */}
            <div role="tablist" dir="ltr" aria-label={t("طريقة العرض")} className="flex shrink-0 justify-center gap-2 pt-3">
              {(["cover", "text"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  aria-label={v === "cover" ? t("الغلاف بس") : t("النص")}
                  onClick={() => pickView(v)}
                  className="grid h-6 w-6 place-items-center"
                >
                  <span className={`block h-2 rounded-full transition-all ${(page === 1) === (v === "text") ? "w-5 bg-[#E7CD94]" : "w-2 bg-[#F4EEE1]/40"}`} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1" />
        )}

        {/* العنوان والمفضلة */}
        <div className="mt-4 flex shrink-0 items-center gap-3">
          <div className="min-w-0 flex-1">
            <Link href={`/${r.category}/${r.id}`} onClick={requestClose} className="line-clamp-2 text-[24px] font-bold leading-[32px] [text-shadow:0_2px_14px_rgba(0,0,0,.55)]">
              {recTitle(r)}
            </Link>
            {/* تحت الاسم: رسالة بس لو فيه حاجة مهمة (خطأ أو حفظ)، مش وصف */}
            {p.error && <p className="truncate text-[13px] leading-[18px] text-[#E7CD94]">{p.error}</p>}
          </div>
          <button
            type="button"
            onClick={() => fav.toggle(r.id)}
            aria-pressed={favorite}
            aria-label={favorite ? t("إزالة من المفضلة") : t("إضافة إلى المفضلة")}
            className={`${cb} h-11 w-11 !text-[#E7CD94]`}
          >
            <HeartIcon filled={favorite} className="h-6 w-6" />
          </button>
        </div>

        {/* شريط التقدّم: خط ودايرة بتمشي، وفوقه منحنى «الأكتر سماعًا» لو موجود (input شفاف فوقهم للسحب) */}
        <div className="mt-[18px] flex shrink-0 flex-col gap-1.5">
          <div className="relative h-9">
            {heatPath && (
              <svg aria-hidden viewBox={`0 0 ${HEAT_BUCKETS} 20`} preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-[13px] h-5 w-full rtl:-scale-x-100">
                <defs>
                  <clipPath id="heat-played">
                    <rect x="0" y="0" width={(pct / 100) * HEAT_BUCKETS} height="20" />
                  </clipPath>
                </defs>
                <path d={heatPath} fill="rgba(244,238,225,.16)" />
                <path d={heatPath} fill="rgba(231,205,148,.42)" clipPath="url(#heat-played)" />
              </svg>
            )}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[11px] h-1 rounded-full bg-[#F4EEE1]/[0.22]">
              <div className="absolute inset-y-0 start-0 rounded-full bg-[#E7CD94]" style={{ width: `${pct}%` }} />
              <span
                className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-[#E7CD94] shadow-[0_0_0_4px_rgba(231,205,148,.18)]"
                style={{ insetInlineStart: `calc(${pct}% - 7px)` }}
              />
            </div>
            <input
              type="range"
              dir="ltr"
              min={0}
              max={max || 1}
              step={1}
              value={Math.min(p.currentTime, max || 1)}
              onChange={(e) => p.seek(Number(e.target.value))}
              disabled={!max}
              data-no-drag
              aria-label={t("التقدّم")}
              aria-valuetext={t("{a} من {b}", { a: formatDuration(p.currentTime), b: formatDuration(max) })}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 rtl:-scale-x-100"
            />
          </div>
          <div className="flex justify-between text-[11px] leading-[14px] tabular-nums text-[#F4EEE1]/70">
            <span>{formatDuration(p.currentTime) || t("٠:٠٠")}</span>
            <span>{max ? `-${formatDuration(remaining) || t("٠:٠٠")}` : t("٠:٠٠")}</span>
          </div>
        </div>

        {/* السابق، رجوع ١٥، تشغيل، تقديم ١٥، التالي. مفيش زرار سرعة: القرآن بيتسمع بسرعته */}
        <div className="mt-3.5 flex shrink-0 items-center justify-between">
          <button type="button" onClick={p.prev} aria-label={t("السابق")} className={`${cb} h-12 w-12`}>
            <NextIcon className="h-6 w-6 ltr:-scale-x-100" />
          </button>
          <button type="button" onClick={() => p.skip(-15)} disabled={!max} aria-label={t("ارجع ١٥ ثانية")} className={`${cb} relative h-[52px] w-[52px]`}>
            <SkipIcon dir={-1} />
          </button>
          <button
            type="button"
            onClick={canRetry ? p.retry : p.toggle}
            aria-label={canRetry ? t("جرّب تاني") : p.isPlaying ? t("إيقاف مؤقت") : t("تشغيل")}
            className="grid h-[76px] w-[76px] place-items-center rounded-full bg-[#E7CD94] text-[#1A1408] shadow-[0_14px_30px_-10px_rgba(231,205,148,.6)]"
          >
            {/* خطأ تحميل: الزرار نفسه بيبقى «جرّب تاني»، وأثناء التحميل دايرة بتلف بدل ما يبان واقف */}
            {canRetry ? (
              <RetryIcon className="h-7 w-7" />
            ) : p.isLoading && !p.isPlaying ? (
              <span aria-hidden className="h-7 w-7 animate-spin rounded-full border-[2.5px] border-current border-t-transparent" />
            ) : p.isPlaying ? (
              <PauseIcon className="h-7 w-7" />
            ) : (
              <PlayIcon className="h-7 w-7" />
            )}
          </button>
          <button type="button" onClick={() => p.skip(15)} disabled={!max} aria-label={t("قدّم ١٥ ثانية")} className={`${cb} relative h-[52px] w-[52px]`}>
            <SkipIcon dir={1} />
          </button>
          <button type="button" onClick={p.next} disabled={atEnd} aria-label={t("التالي")} className={`${cb} h-12 w-12`}>
            <NextIcon className="h-6 w-6 rtl:-scale-x-100" />
          </button>
        </div>

        {/* المؤقّت، حفظ، شارك */}
        <div className="mt-auto flex shrink-0 justify-around pt-4">
          <div className="relative">
            <button type="button" onClick={() => setSleepOpen((o) => !o)} aria-expanded={sleepOpen} aria-label={t("مؤقّت النوم")} className={`${tool} ${p.sleep ? "!text-[#E7CD94]" : ""}`}>
              <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="13" r="8" />
                <path d="M12 9v4l2.5 2.5M9.5 2.5h5" />
              </svg>
              {t("المؤقّت")}
            </button>
            {sleepOpen && (
              <div role="menu" className="absolute bottom-full start-0 z-10 mb-2 w-48 rounded-2xl border border-fg/10 bg-raised p-1.5 text-text shadow-float">
                {SLEEP_OPTIONS.map((o) => (
                  <button
                    key={String(o.value)}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      p.setSleepTimer(o.value);
                      setSleepOpen(false);
                    }}
                    className="flex min-h-10 w-full items-center rounded-xl px-3 text-start text-sm hover:bg-fg/5"
                  >
                    {t(o.label)}
                  </button>
                ))}
                {p.sleep && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      p.setSleepTimer(null);
                      setSleepOpen(false);
                    }}
                    className="mt-1 flex min-h-10 w-full items-center rounded-xl border-t border-fg/10 px-3 text-start text-sm text-gold-soft hover:bg-fg/5"
                  >
                    {t("إلغاء التايمر")}
                  </button>
                )}
              </div>
            )}
          </div>
          {act.canOffline && (
            <button type="button" onClick={act.toggleOffline} disabled={act.saving !== null} aria-label={t("حفظ بدون إنترنت")} className={`${tool} ${act.saved ? "!text-[#E7CD94]" : ""}`}>
              {/* دايرة وسهم زي التصميم */}
              <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                {act.saved ? <path d="m8 12.5 3 3 5-6" /> : <path d="M12 7.5v8M8.5 12.5l3.5 3.5 3.5-3.5" />}
              </svg>
              {act.saving !== null ? `${toArabicDigits(Math.round(act.saving))}${t("٪")}` : act.saved ? t("محفوظة") : t("حفظ")}
            </button>
          )}
          {/* قايمة الاستماع: إيه اللي جاي، وترتيبها بالسحب (موجودة دايمًا، حتى لو التلاوة لوحدها) */}
          <PlayerQueue className={tool}>
            <QueueIcon className="h-[22px] w-[22px]" />
            {t("القايمة")}
          </PlayerQueue>
          <button type="button" onClick={act.share} aria-label={t("مشاركة")} className={tool}>
            <ShareIcon />
            {t("شارك")}
          </button>
        </div>
      </div>

      {/* «التالي»: كارت صغير تحت زي ورقة طالعة، الضغط أو السحب لفوق بيفتح قايمة الاستماع كلها */}
      {upNext ? (
        <PlayerQueue swipeUp className="relative mt-2.5 flex w-full shrink-0 flex-col gap-2 rounded-t-3xl bg-[#F4EEE1]/[0.08] px-5 pb-[26px] pt-2.5 text-start text-[#F4EEE1]">
          <span aria-hidden className="h-1 w-9 self-center rounded-full bg-[#F4EEE1]/30" />
          <span className="flex w-full items-center gap-2.5">
            <span className="flex-none text-[11px] font-bold leading-[15px] text-[#E7CD94]">{t("التالي")}</span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold leading-[18px]">{recTitle(upNext)}</span>
          </span>
        </PlayerQueue>
      ) : (
        <div className="h-7 shrink-0" />
      )}
    </div>
    </>,
    document.body,
  );
}

/** منحنى «الأكتر سماعًا»: مساحة ناعمة من ٥٠ نقطة (٠ لـ ١)، في مربع عرضه ٥٠ وطوله ٢٠ */
function areaPath(v: number[]): string {
  const y = (x: number) => 20 - Math.max(0.06, x) * 18;
  let d = `M0 20 L0 ${y(v[0]).toFixed(2)}`;
  for (let i = 0; i < v.length; i++) {
    const x0 = i;
    const x1 = i + 1;
    const next = v[i + 1] ?? v[i];
    // منحنى بين نص كل حتة واللي بعدها
    d += ` Q${(x0 + 0.5).toFixed(2)} ${y(v[i]).toFixed(2)} ${x1.toFixed(2)} ${((y(v[i]) + y(next)) / 2).toFixed(2)}`;
  }
  return `${d} L${v.length} 20 Z`;
}

/** سهم دايري ورقم ١٥ جواه: dir = -1 رجوع، 1 تقديم */
function SkipIcon({ dir }: { dir: -1 | 1 }) {
  
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-[30px] w-[30px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <g transform={dir === 1 ? "translate(24 0) scale(-1 1)" : undefined}>
        <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
        <path d="M4 3.5v4h4" />
      </g>
      <text x="12" y="15.2" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="currentColor" stroke="none" fontFamily="system-ui, sans-serif">
        {"١٥"}
      </text>
    </svg>
  );
}
