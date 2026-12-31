"use client";

import { useL } from "@/lib/i18n/client";
import { toArabicDigits as arDigits } from "@/lib/format";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import type { Ayah } from "@/lib/api/quranText";
import { surahMarkers, type PartMarker } from "@/lib/quranParts";
import { READING_SIZES, saveReadingSpot, useReading } from "@/lib/useReading";
import { AyahSheet } from "./AyahSheet";

const BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
const QUARTER_LABELS = ["", "ربع الحزب", "نصف الحزب", "ثلاثة أرباع الحزب"];

/** سطر "الجزء ١٥ · الحزب ٢٩" في بداية الجزء أو الحزب */
function PartLine({ m }: { m: PartMarker }) {
  const { t, toArabicDigits, dir } = useL();
  return (
    <span dir={dir} className="my-4 flex items-center gap-3 font-sans text-sm text-gold-soft" style={{ fontSize: "0.875rem", lineHeight: 1.5 }}>
      <span aria-hidden className="h-px flex-1 bg-gradient-to-l ltr:bg-gradient-to-r from-gold/40 to-transparent" />
      {m.juz ? `${t("الجزء {n}", { n: toArabicDigits(m.juz) })} · ` : ""}{t("الحزب {n}", { n: toArabicDigits(m.hizb) })}
      <span aria-hidden className="h-px flex-1 bg-gradient-to-r ltr:bg-gradient-to-l from-gold/40 to-transparent" />
    </span>
  );
}

/** نص السورة للقراءة: علامات الأجزاء والأحزاب، والضغط على آية بيفتح قايمتها */
export function QuranReader({ surah, ayahs, basmala, translation }: { surah: number; ayahs: Ayah[]; basmala: boolean; translation?: string[] }) {
  const withMeaning = !!translation?.length;
  const { t, toArabicDigits } = useL();
  const { size, setSize, setLast, bookmark, setBookmark, theme, setTheme } = useReading();
  // الورق الفاتح للكمبيوتر بس: على الموبايل القارئ ماشي مع مظهر الموقع (فاتح/داكن) زي التصميم
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const light = theme === "light" && desktop;
  const [open, setOpen] = useState<Ayah | null>(null);
  const markers = useMemo(() => surahMarkers(surah), [surah]);
  const firstMarker = markers.get(1);

  useEffect(() => setLast(surah), [surah, setLast]);

  // آخر آية وصلها الزائر: أول آية باينة تحت الهيدر، بتتحفظ بعد ما السكرول يهدى
  useEffect(() => {
    let timer = 0;
    let saved = 0;
    const spot = () => {
      const els = document.querySelectorAll<HTMLElement>('[id^="ayah-"]');
      const line = window.innerHeight * 0.3;
      let n = 0;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.bottom > 80) {
          n = Number(el.id.slice(5));
          if (r.top <= line) continue;
          break;
        }
      }
      return n;
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const n = spot();
        if (n && n !== saved) {
          saved = n;
          saveReadingSpot(surah, n);
        }
      }, 700);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, [surah]);

  // جاي من نتيجة بحث (أو علامة): الآية اللي في الرابط (#ayah-12) بتتعلّم وتنزل الشاشة عليها،
  // والعلامة بتخف لوحدها بعد شوية
  const [highlight, setHighlight] = useState<number | null>(null);
  useEffect(() => {
    let timer = 0;
    let done = 0; // آخر آية اتعلّمت، عشان المحاولات المتكررة متعيدش العلامة
    let userMoved = false; // الزائر بدأ يسكرول بنفسه: منشدّوش تاني
    const tries: number[] = [];
    const apply = (smooth = false) => {
      const n = Number(window.location.hash.match(/^#ayah-(\d+)$/)?.[1]);
      const el = n ? document.getElementById(`ayah-${n}`) : null;
      if (!n || !el) return false;
      if (!userMoved) el.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
      if (done !== n) {
        done = n;
        setHighlight(n);
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setHighlight(null), 8000);
      }
      return true;
    };
    // على الموبايل الصفحة بتاخد وقت أطول: الـ Next بيرجّعها لفوق بعد ما تتعرض، وخط المصحف بيتحمّل
    // بعدها فالآيات بتتحرك من مكانها. فبنحاول لحد ٤ ثواني، وبعد ما الخطوط تخلص تحميل بنظبط تاني،
    // ولو الزائر لمس الشاشة وسكرول بنفسه بنبطّل
    for (const ms of [0, 120, 350, 800, 1400, 2200, 3200, 4200]) tries.push(window.setTimeout(() => apply(), ms));
    document.fonts?.ready.then(() => window.setTimeout(() => apply(), 60));
    const stop = () => {
      userMoved = true;
    };
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    const onHash = () => {
      done = 0;
      userMoved = false;
      apply(true);
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("popstate", onHash);
    // من نفس الصفحة (بحث جوه نفس السورة): الـ Next بيغيّر الـ # من غير hashchange، فالبحث بيبعت الحدث ده
    window.addEventListener("yd-goto-ayah", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("popstate", onHash);
      window.removeEventListener("yd-goto-ayah", onHash);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("wheel", stop);
      tries.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(timer);
    };
  }, [surah]);

  const close = useCallback(() => setOpen(null), []);
  const isBookmarked = (n: number) => bookmark?.surah === surah && bookmark.ayah === n;

  const btn =
    "flex h-11 w-11 items-center justify-center rounded-full text-lg font-semibold text-gold-soft transition-colors hover:bg-fg/5 disabled:opacity-30 disabled:hover:bg-transparent";
  const fontSize = `${READING_SIZES[size]}rem`;

  return (
    <section aria-label={t("نص السورة")} className={`flex flex-col md:glass-card md:gap-6 md:rounded-3xl md:p-10 ${light ? "glass-card reader-light" : ""}`}>
      <div className="flex items-center justify-between gap-3 max-md:hidden">
        <p className="text-xs text-muted">{t("دوس على أي آية تشوف تفسيرها، أو تعلّم عندها، أو تشاركها.")}</p>
        <div className="flex shrink-0 items-center gap-2">
        {/* الوضع الفاتح: لون الورق، أريح في القراءة بالنهار */}
        <button
          type="button"
          onClick={() => setTheme(light ? "dark" : "light")}
          aria-pressed={light}
          aria-label={light ? t("الوضع الداكن") : t("الوضع الفاتح")}
          title={light ? t("الوضع الداكن") : t("الوضع الفاتح")}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-fg/10 text-gold-soft transition-colors hover:bg-fg/5"
        >
          {light ? (
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
            </svg>
          ) : (
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          )}
        </button>
        <div role="group" aria-label={t("حجم الخط")} className="flex shrink-0 items-center gap-1 rounded-full border border-fg/10 p-1">
          <button type="button" onClick={() => setSize(size - 1)} disabled={size === 0} aria-label={t("تصغير الخط")} className={btn}>
            <span className="text-sm">{t("أ")}</span>
          </button>
          <button
            type="button"
            onClick={() => setSize(size + 1)}
            disabled={size === READING_SIZES.length - 1}
            aria-label={t("تكبير الخط")}
            className={btn}
          >
            <span className="text-xl">{t("أ")}</span>
          </button>
        </div>
        </div>
      </div>

      {/* لو الجزء أو الحزب بيبدأ مع أول السورة، السطر بيتحط فوق البسملة */}
      {firstMarker && firstMarker.quarter === 0 && <PartLine m={firstMarker} />}

      {basmala && (
        <p dir="rtl" lang="ar" className="mb-2 text-center font-quran max-md:text-text md:mb-0 md:text-gold-soft" style={{ fontSize, lineHeight: 2.2 }}>
          {BASMALA}
        </p>
      )}

      <div
        dir="rtl"
        lang="ar"
        className={withMeaning ? "flex flex-col font-quran" : "text-justify font-quran max-md:[text-align-last:center]"}
        style={{ fontSize, lineHeight: withMeaning ? 2.1 : 2.4 }}
      >
        {ayahs.map((a) => {
          const m = markers.get(a.n);
          const marked = isBookmarked(a.n);
          return (
            <Fragment key={a.n}>
              {m && a.n > 1 && m.quarter === 0 && <PartLine m={m} />}
              {m && m.quarter > 0 && (
                <span className="text-gold" title={`${t(QUARTER_LABELS[m.quarter])} ${toArabicDigits(m.hizb)}`}>
                  <span aria-hidden>{t("۞")} </span>
                  <span className="sr-only">
                    {t(QUARTER_LABELS[m.quarter])} {toArabicDigits(m.hizb)}
                  </span>
                </span>
              )}
              <span
                id={`ayah-${a.n}`}
                role="button"
                tabIndex={0}
                aria-label={`${t("الآية {n}", { n: toArabicDigits(a.n) })}${marked ? t("، عليها علامة") : ""}`}
                aria-current={highlight === a.n ? "true" : undefined}
                onClick={() => setOpen(a)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpen(a))}
                className={`scroll-mt-28 cursor-pointer rounded-lg transition-colors duration-700 hover:text-gold-soft focus-visible:bg-fg/5 focus-visible:outline-none ${
                  open?.n === a.n ? "bg-gold/15 text-gold-soft" : highlight === a.n ? "bg-gold/25 shadow-[0_0_0_6px_rgb(var(--c-gold)/0.25)]" : ""
                } ${marked ? "underline decoration-gold/70 decoration-2 underline-offset-[0.5em]" : ""}`}
              >
                {a.text} <span className="text-gold/80 max-md:hidden">﴿{arDigits(a.n)}﴾</span>
                <AyahStar n={a.n} />
                {marked && <span aria-hidden className="text-gold"> ★</span>}{" "}
              </span>
              {withMeaning && (
                <p dir="ltr" lang="en" className="mb-5 mt-1 border-b border-fg/10 pb-5 font-sans text-base leading-7 text-text/80" style={{ fontSize: "1rem", lineHeight: 1.75 }}>
                  <span className="me-2 text-sm font-semibold text-gold-soft">{a.n}.</span>
                  {translation![a.n - 1]}
                </p>
              )}
            </Fragment>
          );
        })}
      </div>
      {withMeaning && <p className="text-xs text-muted">Translation of the meanings: Saheeh International (via alquran.cloud).</p>}

      {open && (
        <AyahSheet
          surah={surah}
          ayah={open.n}
          text={open.text}
          ayahs={ayahs}
          bookmarked={isBookmarked(open.n)}
          onToggleBookmark={() => setBookmark(isBookmarked(open.n) ? null : { surah, ayah: open.n })}
          meaning={translation?.[open.n - 1]}
          onClose={close}
        />
      )}
    </section>
  );
}
/** رقم الآية في نجمة (الموبايل، زي التصميم) */
function AyahStar({ n }: { n: number }) {
  return (
    <span aria-hidden className="relative mx-[0.15em] inline-grid h-[1.15em] w-[1.15em] place-items-center align-middle md:hidden">
      <svg viewBox="0 0 24 24" className="absolute inset-0 h-full w-full text-gold">
        <path d="M12 2.2l2.9 2.9h4v4L21.8 12l-2.9 2.9v4h-4L12 21.8l-2.9-2.9h-4v-4L2.2 12l2.9-2.9v-4h4z" fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
      </svg>
      <span className="relative font-sans text-[0.4em] font-bold leading-none text-gold-soft">{arDigits(n)}</span>
    </span>
  );
}
