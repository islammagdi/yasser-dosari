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

  // فوق الفيديو في المقتطفات: غامق وشفاف زي ريلز
  const barTone = onClips ? "bg-black/55 text-white/75 backdrop-blur-md border-white/10" : "glass text-muted border-fg/10";

  return (
    <nav
      aria-label={t("التنقل الرئيسي")}
      className={`fixed inset-x-0 bottom-0 z-[48] border-t pb-[env(safe-area-inset-bottom)] xl:hidden ${barTone}`}
    >
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-5">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className="flex h-16 w-full flex-col items-center justify-center gap-0.5 transition-colors"
            >
              <span
                className={`relative flex h-8 w-12 items-center justify-center rounded-full transition-colors sm:w-14 ${
                  tab.active ? (onClips ? "bg-white/20 text-white" : "bg-accent text-[#fff] dark:text-accent-ink") : ""
                }`}
              >
                {tab.icon}
                {/* الإذاعة بقت في «مكتبتي»: نقطة حمرا على التاب وهي شغّالة */}
                {tab.key === "library" && radioOnAir && (
                  <span aria-hidden className="absolute end-1.5 top-0.5 h-2 w-2 animate-pulse rounded-full bg-[#E5484D] ring-2 ring-raised motion-reduce:animate-none" />
                )}
              </span>
              <span className={`whitespace-nowrap text-[11px] leading-4 ${tab.active ? (onClips ? "font-semibold text-white" : "font-semibold text-text") : ""}`}>
                {t(tab.label)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const ico = { "aria-hidden": true, viewBox: "0 0 24 24", className: "h-[22px] w-[22px]", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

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
const LibraryIcon = () => (
  <svg {...ico}>
    <path d="M5 4v16M10 4v16" />
    <path d="m14.5 4.6 5 14.8" />
  </svg>
);
