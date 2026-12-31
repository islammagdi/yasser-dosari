"use client";

import { useBackClose } from "@/lib/useBackClose";
import { SyncRow } from "./SyncButton";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { usePathname } from "@/lib/i18n/nav";
import { useEffect, useId, useState } from "react";
import { CATEGORIES } from "@/lib/categories";
import { lockScroll } from "@/lib/scrollLock";
import { FEEDBACK_URL, feedbackHref } from "@/lib/site";
import { useSeason } from "@/lib/useSeason";
import { useRadioSeen } from "@/lib/useRadioSeen";
import { usePlayer } from "./PlayerProvider";

/**
 * شريط التابات تحت (موبايل وتابلت، أقل من ١٢٨٠px) زي التطبيقات:
 * الرئيسية، التلاوات (لوحة بالأقسام)، مقتطفات، المصحف، المزيد (لوحة بباقي الصفحات).
 * ارتفاعه في --tabbar (globals.css)، وشريط المشغّل والمقتطفات بيترفعوا فوقه بنفس المتغيّر.
 */
type Sheet = "recitations" | "more" | null;

const MORE_PATHS = ["/surah", "/favorites", "/playlists", "/saved", "/imamate", "/about", "/faq", "/transfer", "/search"];

export function MobileTabBarRamadan() {
  const { t, href } = useL();
  const pathname = usePathname();
  const [sheet, setSheet] = useState<Sheet>(null);
  const ramadan = useSeason() === "ramadan";
  const onClips = pathname === "/clips";

  // اللوحة بتتقفل لما تروح صفحة تانية
  useEffect(() => setSheet(null), [pathname]);
  useBackClose(!!sheet, () => setSheet(null));
  useEffect(() => {
    if (!sheet) return;
    const unlock = lockScroll();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setSheet(null);
    document.addEventListener("keydown", esc);
    return () => {
      unlock();
      document.removeEventListener("keydown", esc);
    };
  }, [sheet]);

  const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  const onCategory = CATEGORIES.some((c) => under(`/${c.slug}`));
  const player = usePlayer();
  const radioSeen = useRadioSeen();
  const radioOnAir = Boolean(player.radio && player.isPlaying);
  const onMore = MORE_PATHS.some(under);

  type Tab = { key: string; label: string; icon: React.ReactNode; href?: string; sheet?: Sheet; active: boolean };
  const tabs: Tab[] = ramadan
    ? [
        // رمضان: الليالي (الرئيسية بوضع رمضان)، المقاطع، ختمتي، الإذاعة، والمزيد فيه الأقسام كلها والمصحف
        { key: "nights", label: "الليالي", icon: <MoonIcon />, href: "/nights", active: under("/nights") && !sheet },
        { key: "clips", label: "المقاطع", icon: <ReelIcon />, href: "/clips/ramadan", active: under("/clips") && !sheet },
        { key: "khatma", label: "ختمتي", icon: <KhatmaIcon />, href: "/#khatma", active: false },
        { key: "radio", label: "الإذاعة", icon: <RadioIcon />, href: "/radio", active: under("/radio") && !sheet },
        { key: "more", label: "المزيد", icon: <MoreIcon />, sheet: "more", active: sheet === "more" || ((onMore || onCategory || under("/quran")) && !sheet) },
      ]
    : [
        { key: "home", label: "الرئيسية", icon: <HomeIcon />, href: "/", active: pathname === "/" && !sheet },
        { key: "rec", label: "التلاوات", icon: <HeadphonesIcon />, sheet: "recitations", active: sheet === "recitations" || (onCategory && !sheet) },
        { key: "radio", label: "الإذاعة", icon: <RadioIcon />, href: "/radio", active: under("/radio") && !sheet },
        { key: "clips", label: "مقتطفات", icon: <ReelIcon />, href: "/clips", active: onClips && !sheet },
        { key: "quran", label: "المصحف", icon: <BookIcon />, href: "/quran", active: under("/quran") && !sheet },
        { key: "more", label: "المزيد", icon: <MoreIcon />, sheet: "more", active: sheet === "more" || (onMore && !sheet) },
      ];

  // فوق الفيديو في المقتطفات: غامق وشفاف زي ريلز
  const barTone = onClips && !sheet ? "bg-black/55 text-white/75 backdrop-blur-md border-white/10" : "glass text-muted border-fg/10";

  return (
    <>
      {sheet && <TabSheet kind={sheet} ramadan={ramadan} onClose={() => setSheet(null)} />}
      <nav
        aria-label={t("التنقل الرئيسي")}
        className={`fixed inset-x-0 bottom-0 z-[48] border-t pb-[env(safe-area-inset-bottom)] xl:hidden ${barTone}`}
      >
        <ul className={`mx-auto grid h-16 max-w-xl ${tabs.length === 6 ? "grid-cols-6" : "grid-cols-5"}`}>
          {tabs.map((tab) => {
            const inner = (
              <>
                <span
                  className={`relative flex h-8 w-12 items-center justify-center rounded-full transition-colors duration-300 ease-out sm:w-14 ${
                    tab.active ? (onClips && !sheet ? "bg-white/20 text-white" : "bg-accent text-accent-ink") : ""
                  }`}
                >
                  {tab.icon}
                  {/* الإذاعة: نقطة حمرا وهي شغّالة، وعلامة «جديد» لحد أول تشغيل */}
                  {tab.key === "radio" && radioOnAir && (
                    <span aria-hidden className="absolute end-1.5 top-0.5 h-2 w-2 animate-pulse rounded-full bg-[#E5484D] ring-2 ring-raised motion-reduce:animate-none" />
                  )}
                  {tab.key === "radio" && !radioOnAir && !radioSeen && (
                    <span className="absolute -end-2 -top-1.5 rounded-full bg-[#CDAA62] px-1.5 text-[9px] font-bold leading-4 text-[#1A1408]">{t("جديد")}</span>
                  )}
                </span>
                <span className={`caption-5 ${tab.active ? (onClips && !sheet ? "font-semibold text-white" : "font-semibold text-text") : ""}`}>{t(tab.label)}</span>
              </>
            );
            const cls = "flex h-16 w-full flex-col items-center justify-center gap-0.5 transition-colors duration-300 ease-out active:scale-[0.98]";
            return (
              <li key={tab.key}>
                {tab.href ? (
                  <Link href={tab.href} aria-current={tab.active ? "page" : undefined} onClick={() => setSheet(null)} className={cls}>
                    {inner}
                  </Link>
                ) : (
                  <button
                    type="button"
                    aria-expanded={sheet === tab.sheet}
                    aria-haspopup="dialog"
                    onClick={() => setSheet((s) => (s === tab.sheet ? null : tab.sheet!))}
                    className={cls}
                  >
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

function TabSheet({ kind, ramadan, onClose }: { kind: "recitations" | "more"; ramadan: boolean; onClose: () => void }) {
  const { t } = useL();
  const pathname = usePathname();
  const titleId = useId();
  const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  const row = (active: boolean) =>
    `flex min-h-14 items-center gap-3 rounded-2xl px-4 title-3 transition-colors duration-300 ease-out ${active ? "bg-accent/10 font-semibold text-text" : "text-text hover:bg-fg/5"}`;

  // الأقسام الخمسة: لوحة «التلاوات»، وفي رمضان بتبقى أول حاجة في «المزيد»
  const categories = (
    <ul className="mx-auto flex max-w-xl flex-col gap-1">
      {CATEGORIES.map((c) => {
        const active = under(`/${c.slug}`);
        return (
          <li key={c.slug}>
            <Link href={`/${c.slug}`} aria-current={active ? "page" : undefined} onClick={onClose} className={row(active)}>
              {t(c.title)}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {/* الخلفية: بتغطي الصفحة والمشغّل، وشريط التابات يفضل ظاهر وتقدر تدوس عليه */}
      <div aria-hidden onClick={onClose} className="fixed inset-x-0 top-0 bottom-[var(--tabbar)] z-[47] bg-black/40 xl:hidden" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-x-0 bottom-[var(--tabbar)] z-[47] max-h-[70dvh] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-fg/10 bg-raised px-3 pb-3 pt-2 text-text shadow-float xl:hidden"
      >
        <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-fg/15" />
        <h2 id={titleId} className="px-4 pb-2 heading-6">
          {kind === "recitations" ? t("التلاوات") : t("المزيد")}
        </h2>
        {kind === "recitations" ? (
          categories
        ) : (
          <>
          {ramadan && (
            <>
              {categories}
              <div aria-hidden className="mx-auto my-2 h-px max-w-xl bg-fg/10" />
            </>
          )}
          <ul className="mx-auto flex max-w-xl flex-col gap-1">
            {/* في رمضان المصحف مش في الشريط (مكانه الإذاعة)، فبيبقى هنا */}
            {ramadan && (
              <li>
                <Link href="/quran" onClick={onClose} aria-current={under("/quran") ? "page" : undefined} className={row(under("/quran"))}>
                  {t("المصحف")}
                </Link>
              </li>
            )}
            {/* في رمضان تاب المقاطع بيفتح مقاطع رمضان، فكل المقتطفات هنا */}
            {ramadan && (
              <li>
                <Link href="/clips" onClick={onClose} aria-current={pathname === "/clips" ? "page" : undefined} className={row(pathname === "/clips")}>
                  {t("المقتطفات")}
                </Link>
              </li>
            )}
            <li>
              <Link href="/surah" onClick={onClose} aria-current={under("/surah") ? "page" : undefined} className={row(under("/surah"))}>
                
                {t("التلاوات بالسور")}
              </Link>
            </li>
            <li>
              <Link href="/imamate" onClick={onClose} aria-current={under("/imamate") ? "page" : undefined} className={row(under("/imamate"))}>
                
                {t("جدول الإمامة")}
              </Link>
            </li>
            <li>
              {/* المفضلة بقت جوه قوائم التشغيل */}
              <Link href="/playlists" onClick={onClose} aria-current={under("/playlists") || under("/favorites") ? "page" : undefined} className={row(under("/playlists") || under("/favorites"))}>
                
                {t("قوائم التشغيل")}
              </Link>
            </li>
            <li>
              <SyncRow onClose={onClose} className={row(false)} />
            </li>
            <li>
              <Link href="/saved" onClick={onClose} aria-current={under("/saved") ? "page" : undefined} className={row(under("/saved"))}>
                
                {t("المحفوظات (بدون إنترنت)")}
              </Link>
            </li>
            <li aria-hidden className="my-1 h-px bg-fg/10" />
            <li>
              <Link href="/faq" onClick={onClose} className="flex min-h-12 items-center rounded-2xl px-4 body-6 text-muted hover:bg-fg/5 hover:text-text">
                {t("الأسئلة الشائعة")}
              </Link>
            </li>
            <li>
              <Link href="/about" onClick={onClose} className="flex min-h-12 items-center rounded-2xl px-4 body-6 text-muted hover:bg-fg/5 hover:text-text">
                
                {t("عن الموقع")}
              </Link>
            </li>
            <li>
              <a
                href={feedbackHref}
                {...(FEEDBACK_URL ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="flex min-h-12 items-center rounded-2xl px-4 body-4 text-gold-soft hover:bg-fg/5"
              >
                
                {t("اقترح تحسينًا")}
              </a>
            </li>
          </ul>
          </>
        )}
      </div>
    </>
  );
}

const ico = { "aria-hidden": true, viewBox: "0 0 24 24", className: "h-[22px] w-[22px]", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const MoonIcon = () => (
  <svg {...ico}>
    <path d="M19 15.5A8 8 0 0 1 8.5 5a7 7 0 1 0 10.5 10.5z" />
  </svg>
);
const KhatmaIcon = () => (
  <svg {...ico}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 4a8 8 0 0 1 8 8h-8z" fill="currentColor" stroke="none" />
  </svg>
);
const HomeIcon = () => (
  <svg {...ico}>
    <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
  </svg>
);
const HeadphonesIcon = () => (
  <svg {...ico}>
    <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <rect x="3.5" y="14" width="4" height="6" rx="1.5" />
    <rect x="16.5" y="14" width="4" height="6" rx="1.5" />
  </svg>
);
const RadioIcon = () => (
  <svg {...ico}>
    <circle cx="12" cy="12" r="2" />
    <path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8" />
  </svg>
);
const ReelIcon = () => (
  <svg {...ico}>
    <rect x="5" y="3" width="14" height="18" rx="3" />
    <path d="M10.5 9.5v5l4-2.5z" fill="currentColor" />
  </svg>
);
const BookIcon = () => (
  <svg {...ico}>
    <path d="M12 6.5C10.2 5 7.6 4.5 4 4.8v13.4c3.6-.3 6.2.2 8 1.8 1.8-1.6 4.4-2.1 8-1.8V4.8c-3.6-.3-6.2.2-8 1.7z" />
    <path d="M12 6.5V20" />
  </svg>
);
const MoreIcon = () => (
  <svg {...ico}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
  </svg>
);
