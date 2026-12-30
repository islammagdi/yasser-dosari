"use client";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { usePathname } from "@/lib/i18n/nav";
import { CATEGORIES } from "@/lib/categories";
import { usePlayer } from "./PlayerProvider";

/**
 * شريط التابات تحت (موبايل وتابلت، أقل من ١٢٨٠px) زي التطبيقات، ٥ تابات:
 * الرئيسية، التلاوات، الإذاعة (زرار في النص)، المقتطفات، مكتبتي. المصحف (القراءة) بيتفتح من مكتبتي ومن كارت الورد في الرئيسية.
 * اللي كان في «المزيد» (الإذاعة، الجدول، القوايم، المحفوظ، الربط، عن الموقع) بقى في «مكتبتي».
 * ارتفاعه في --tabbar (globals.css)، وشريط المشغّل والمقتطفات بيترفعوا فوقه بنفس المتغيّر.
 */
const LIBRARY_PATHS = ["/library", "/history", "/favorites", "/playlists", "/saved", "/transfer", "/about", "/settings", "/contact", "/faq", "/quran", "/imamate"];

export function MobileTabBar() {
  const { t } = useL();
  const pathname = usePathname();
  const onClips = pathname === "/clips";
  const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  const onCategory = CATEGORIES.some((c) => under(`/${c.slug}`)) || under("/surah");
  const player = usePlayer();
  const radioOnAir = Boolean(player.radio && player.isPlaying);

  const tabs: { key: string; label: string; icon: React.ReactNode; href: string; active: boolean }[] = [
    { key: "home", label: "الرئيسية", icon: <HomeIcon />, href: "/", active: pathname === "/" },
    // لحد ما صفحة التلاوات الجديدة تتبني: بتفتح على الفروض، وأي قسم بيعلّم التاب
    { key: "rec", label: "التلاوات", icon: <HeadphonesIcon />, href: "/fard", active: onCategory },
    // الإذاعة في النص كزرار دهبي طالع فوق الشريط (FAB)
    { key: "radio", label: "الإذاعة", icon: <RadioIcon />, href: "/radio", active: under("/radio") },
    { key: "clips", label: "المقتطفات", icon: <ClipsIcon />, href: "/clips", active: onClips },
    { key: "library", label: "مكتبتي", icon: <LibraryIcon />, href: "/library", active: LIBRARY_PATHS.some(under) },
  ];

  // قارئ السورة على الموبايل: شاشة قراءة كاملة من غير التابات (زي التصميم)، والرجوع من الهيدر
  if (/^\/quran\/\d+/.test(pathname)) return null;

  // فوق الفيديو في المقتطفات، وشاشة الإذاعة وهي على الهواء: غامق. غير كده: لون الصفحة وخط رفيع فوق (زي التصميم)
  const dark = onClips || (under("/radio") && Boolean(player.radio));
  const barTone = dark ? "bg-[#0B1310] border-white/[0.08]" : "bg-ink border-line";

  return (
    <nav
      aria-label={t("التنقل الرئيسي")}
      className={`fixed inset-x-0 bottom-0 z-[48] border-t pb-[env(safe-area-inset-bottom)] xl:hidden ${barTone}`}
    >
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center px-1">
        {tabs.map((tab) =>
          tab.key === "radio" ? (
            <li key={tab.key} className="self-end">
              <Link
                href={tab.href}
                aria-current={tab.active ? "page" : undefined}
                aria-label={radioOnAir ? `${t("الإذاعة")} · ${t("شغّالة دلوقتي")}` : t("الإذاعة")}
                className={`flex w-full flex-col items-center gap-[3px] pb-1 text-[11px] leading-[14px] ${
                  tab.active ? (dark ? "font-bold text-[#E7CD94]" : "font-bold text-gold-soft") : dark ? "text-white/60" : "text-muted"
                }`}
              >
                <span
                  className={`relative -mt-[30px] grid h-[58px] w-[58px] place-items-center rounded-full bg-[linear-gradient(160deg,#F0D9A4,#CDAA62)] text-[#2A1E08] shadow-[0_0_0_5px_var(--fab-ring),0_14px_26px_-8px_rgba(205,170,98,.65)] ${
                    dark ? "[--fab-ring:#0B1310]" : "[--fab-ring:rgb(var(--c-ink))]"
                  }`}
                >
                  {radioOnAir && (
                    <>
                      <span aria-hidden className="absolute -inset-[7px] animate-[fab-wave_2.4s_ease-out_infinite] rounded-full border-2 border-[#E7CD94]/45 motion-reduce:animate-none" />
                      <span aria-hidden className="absolute -inset-[14px] animate-[fab-wave_2.4s_ease-out_1.2s_infinite] rounded-full border border-[#E7CD94]/20 motion-reduce:animate-none" />
                    </>
                  )}
                  <RadioIcon big />
                  {/* الإذاعة شغّالة: نقطة خضرا صغيرة (مش «مباشر»: هي تلاوات مسجّلة ورا بعض) */}
                  {radioOnAir && (
                    <span aria-hidden className={`absolute -start-0 top-0 h-3 w-3 rounded-full bg-[#7FD6A4] ring-2 ${dark ? "ring-[#0B1310]" : "ring-ink"}`} />
                  )}
                </span>
                <span className="whitespace-nowrap">{t(tab.label)}</span>
              </Link>
            </li>
          ) : (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={tab.active ? "page" : undefined}
                className={`flex w-full flex-col items-center gap-[3px] py-1 text-[11px] leading-[14px] transition-colors ${
                  tab.active ? (dark ? "font-bold text-white" : "font-bold text-gold-soft") : dark ? "text-white/60" : "text-muted"
                }`}
              >
                <span className="relative" data-on={tab.active || undefined}>
                  {tab.icon}
                </span>
                <span className="whitespace-nowrap">{t(tab.label)}</span>
              </Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}

/* الأيقونات زي التصميم: خط ١٫٧، والتاب المختار ٢ */
const ico = {
  "aria-hidden": true,
  viewBox: "0 0 24 24",
  className: "h-[22px] w-[22px] [stroke-width:1.7] [[data-on]>&]:[stroke-width:2]",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const HomeIcon = () => (
  <svg {...ico}>
    <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
  </svg>
);
/** سماعة (الاستماع)، مش نوتة موسيقى */
const HeadphonesIcon = () => (
  <svg {...ico}>
    <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <rect x="3" y="14" width="4.5" height="7" rx="2" />
    <rect x="16.5" y="14" width="4.5" height="7" rx="2" />
  </svg>
);
const RadioIcon = ({ big }: { big?: boolean }) => (
  <svg {...ico} className={big ? "h-[26px] w-[26px] [stroke-width:2]" : ico.className}>
    <circle cx="12" cy="12" r="2" />
    <path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8" />
  </svg>
);
const ClipsIcon = () => (
  <svg {...ico}>
    <rect x="5" y="3" width="14" height="18" rx="3" />
    <path d="M10.5 9.5v5l4-2.5z" fill="currentColor" />
  </svg>
);
const LibraryIcon = () => (
  <svg {...ico}>
    <path d="M4 4v16M9 4v16" />
    <path d="m13.5 4.5 5.5 15" />
  </svg>
);
