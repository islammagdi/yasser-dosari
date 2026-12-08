"use client";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { usePathname } from "@/lib/i18n/nav";
import { CATEGORIES } from "@/lib/categories";
import { usePlayer } from "./PlayerProvider";

/**
 * شريط التابات تحت (موبايل وتابلت، أقل من ١٢٨٠px) زي التطبيقات، ٥ تابات:
 * الرئيسية، التلاوات، المصحف، المقتطفات، مكتبتي.
 * اللي كان في «المزيد» (الإذاعة، الجدول، القوايم، المحفوظ، الربط، عن الموقع) بقى في «مكتبتي».
 * ارتفاعه في --tabbar (globals.css)، وشريط المشغّل والمقتطفات بيترفعوا فوقه بنفس المتغيّر.
 */
const LIBRARY_PATHS = ["/library", "/favorites", "/playlists", "/saved", "/transfer", "/about", "/radio", "/settings"];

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
    { key: "quran", label: "المصحف", icon: <BookIcon />, href: "/quran", active: under("/quran") },
    { key: "clips", label: "المقتطفات", icon: <ReelIcon />, href: "/clips", active: onClips },
    { key: "library", label: "مكتبتي", icon: <LibraryIcon />, href: "/library", active: LIBRARY_PATHS.some(under) },
  ];

  // فوق الفيديو في المقتطفات: غامق زي ريلز. غير كده: لون الصفحة وخط رفيع فوق (زي التصميم)
  // قارئ السورة على الموبايل: شاشة قراءة كاملة من غير التابات (زي التصميم)، والرجوع من الهيدر
  if (/^\/quran\/\d+/.test(pathname)) return null;

  const barTone = onClips ? "bg-[#0B1310] border-white/[0.08]" : "bg-ink border-line";

  return (
    <nav
      aria-label={t("التنقل الرئيسي")}
      className={`fixed inset-x-0 bottom-0 z-[48] border-t pb-[env(safe-area-inset-bottom)] xl:hidden ${barTone}`}
    >
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center px-1">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={`flex w-full flex-col items-center gap-[3px] py-1 text-[11px] leading-[14px] transition-colors ${
                tab.active ? (onClips ? "font-bold text-white" : "font-bold text-gold-soft") : onClips ? "text-white/60" : "text-muted"
              }`}
            >
              <span className="relative" data-on={tab.active || undefined}>
                {tab.icon}
                {/* الإذاعة بقت في «مكتبتي»: نقطة حمرا على التاب وهي شغّالة */}
                {tab.key === "library" && radioOnAir && (
                  <span aria-hidden className="absolute -end-1 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-[#E5484D] ring-2 ring-ink motion-reduce:animate-none" />
                )}
              </span>
              <span className="whitespace-nowrap">{t(tab.label)}</span>
            </Link>
          </li>
        ))}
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
const HeadphonesIcon = () => (
  <svg {...ico}>
    <path d="M9 18V5l11-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="17" cy="16" r="3" />
  </svg>
);
const ReelIcon = () => (
  <svg {...ico}>
    <rect x="6" y="3" width="12" height="18" rx="3" />
    <path d="m10.5 9.5 4 2.5-4 2.5z" />
  </svg>
);
const BookIcon = () => (
  <svg {...ico}>
    <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z" />
    <path d="M12 6.5v13" />
  </svg>
);
const LibraryIcon = () => (
  <svg {...ico}>
    <path d="M4 4v16M9 4v16" />
    <path d="m13.5 4.5 5.5 15" />
  </svg>
);
