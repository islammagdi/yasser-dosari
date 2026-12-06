"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/lib/i18n/nav";
import { useL } from "@/lib/i18n/client";

/**
 * شريط رفيع لصفحة السورة: بيظهر لما القارئ يعدّي الهيدر ويسحب لفوق، ويختفي وهو نازل يقرأ.
 * فيه «رجوع» للمصحف، واسم السورة (الضغط عليه يطلع لأول السورة)، وزرار الاستماع،
 * فالقارئ يتنقل من غير ما يضيّع مكانه في السورة.
 * بيقعد تحت هيدر الموقع الثابت (أول header.sticky، بيقيس ارتفاعه)، والهيدر الكبير بتاع الصفحة بيتعلّم بـ anchorId.
 */
export function SurahStickyBar({
  anchorId,
  title,
  sub,
  listenHref,
}: {
  anchorId: string;
  title: string;
  sub: string;
  listenHref: string;
}) {
  const { t } = useL();
  const [past, setPast] = useState(false);
  const [up, setUp] = useState(false);
  const [top, setTop] = useState(0);
  const lastY = useRef(0);

  // عدّى الهيدر الكبير ولا لا
  useEffect(() => {
    const el = document.getElementById(anchorId);
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setPast(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [anchorId]);

  // اتجاه السكرول: حركات صغيرة (أقل من ٨px) مش بتغيّر حاجة عشان الشريط ميرعشش
  useEffect(() => {
    lastY.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const d = y - lastY.current;
      if (Math.abs(d) < 8) return;
      setUp(d < 0);
      lastY.current = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // مكانه: تحت هيدر الموقع الثابت مباشرة
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("header.sticky");
    if (!header) return;
    const measure = () => setTop(Math.max(0, Math.round(header.getBoundingClientRect().bottom)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

  const shown = past && up;

  return (
    <div
      style={{ top }}
      className={`fixed inset-x-0 z-20 px-3 transition-[transform,opacity,visibility] duration-200 motion-reduce:transition-none ${
        shown ? "translate-y-0 opacity-100" : "invisible -translate-y-3 opacity-0"
      }`}
    >
      <div className="mx-auto mt-2 flex h-14 max-w-4xl items-center gap-2 rounded-full border border-line bg-raised/90 pe-1.5 ps-1.5 shadow-float backdrop-blur-xl">
        <Link
          href="/quran"
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm text-muted transition-colors hover:bg-gold/10 hover:text-text"
        >
          <span aria-hidden className="rtl:rotate-0 ltr:rotate-180">→</span>
          {t("رجوع")}
        </Link>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          title={t("أعلى السورة")}
          className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-2"
        >
          <span className="truncate font-display text-lg font-bold">{title}</span>
          <span className="hidden shrink-0 text-xs text-gold-soft sm:inline">{sub}</span>
        </button>
        <Link
          href={listenHref}
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
        >
          <span aria-hidden>▶</span>
          {t("استمع")}
        </Link>
      </div>
    </div>
  );
}
