"use client";

// هيدر الموقع في الوضع العادي: نفس البرودكشن بالظبط (من main). هيدر رمضان في SiteHeader.tsx

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { usePathname } from "@/lib/i18n/nav";
import { CATEGORIES } from "@/lib/categories";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { LangSwitch, TranslateIcon } from "./LangSwitch";
import { PlaylistIcon, SearchIcon } from "./icons";
import { SyncButton } from "./SyncButton";

/**
 * ديسكتوب (من ١٢٨٠px، تصميم Figma «Ind Header»): اللوجو والأقسام على اليمين، والأدوات على الشمال
 * موبايل وتابلت: اللوجو، والبحث، والثيم بس. التنقل كله في شريط التابات اللي تحت (MobileTabBar)
 */
export function SiteHeaderClassic() {
  const { t } = useL();
  
  const pathname = usePathname();
  const onPlaylists = pathname === "/favorites" || pathname === "/playlists" || pathname.startsWith("/playlists/");
  const onQuran = pathname === "/quran" || pathname.startsWith("/quran/");
  const onClips = pathname === "/clips";
  const onSurah = pathname === "/surah" || pathname.startsWith("/surah/");
  const onSearch = pathname === "/search";
  const isActive = (slug: string) => pathname === `/${slug}` || pathname.startsWith(`/${slug}/`);

  const iconBtn = "glass-card relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors md:h-12 md:w-12";

  // ديسكتوب (Figma: Ind Header): عناصر بارتفاع الهيدر كله (٧٢)، والنشط بخلفية accent وخط تحته
  const navItems = [
    { href: "/", label: "الرئيسية", active: pathname === "/" },
    ...CATEGORIES.map((c) => ({ href: `/${c.slug}`, label: c.label, active: isActive(c.slug) })),
    { href: "/quran", label: "قراءة", active: onQuran },
    { href: "/radio", label: "الإذاعة", active: pathname === "/radio" },
    { href: "/clips", label: "مقتطفات", active: onClips },
    { href: "/surah", label: "السور", active: onSurah },
  ];
  const deskAction = "relative flex h-[72px] shrink-0 items-center justify-center gap-1 rounded-sm px-2 text-text transition-colors hover:bg-fg/5";


  return (
    <header className="glass sticky top-0 z-30 border-b border-gold/25">
      {/* ---------- ديسكتوب ---------- */}
      <div className="mx-auto hidden h-[72px] max-w-page items-center justify-between gap-4 px-8 xl:flex">
        <div className="flex min-w-0 items-center gap-4">
          <Link href="/" className="flex h-[72px] shrink-0 items-center">
            <Logo label={t("الشيخ ياسر الدوسري")} className="h-11 w-[176px]" />
          </Link>
          <nav aria-label={t("الأقسام")} className="flex items-center gap-1">
            {navItems.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={n.active ? "page" : undefined}
                className={`relative flex h-[72px] items-center justify-center whitespace-nowrap rounded-sm px-3 text-base leading-6 transition-colors 2xl:px-4 ${
                  // النشط: في الفاتح الأخضر الأساسي والكلمة بيضا، وفي الغامق دهبي زي التصميم
                  n.active
                    ? "bg-accent font-semibold text-[#fff] dark:text-accent-ink"
                    : "font-medium text-text hover:bg-fg/5"
                }`}
              >
                {t(n.label)}
                {n.active && (
                  <span aria-hidden className="absolute inset-x-2 bottom-0 h-1.5 rounded-full bg-[#fff]/45 dark:bg-accent-hover" />
                )}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center">
          <LangSwitch className={`${deskAction} min-w-[72px] px-4 font-medium`}>
            <TranslateIcon />
          </LangSwitch>
          <Link href="/search" aria-label={t("البحث")} aria-current={onSearch ? "page" : undefined} className={`${deskAction} ${onSearch ? "text-gold" : ""}`}>
            <SearchIcon className="h-6 w-6" />
          </Link>
          {/* قوائم التشغيل (والمفضلة جواها): على الموبايل موجودة في «المزيد»، وعلى الديسكتوب هنا */}
          <Link
            href="/playlists"
            aria-label={t("قوائم التشغيل")}
            title={t("قوائم التشغيل")}
            aria-current={onPlaylists ? "page" : undefined}
            className={`${deskAction} ${onPlaylists ? "text-gold" : ""}`}
          >
            <PlaylistIcon className="h-6 w-6" />
          </Link>
          <SyncButton className={deskAction} />
          <ThemeToggle className={deskAction} />
        </div>
      </div>

      {/* ---------- موبايل وتابلت ---------- */}
      <div className="mx-auto grid max-w-page grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-2.5 sm:px-6 md:py-3 xl:hidden">
        <Link href="/" className="flex min-h-11 items-center justify-self-start">
          <Logo label={t("الشيخ ياسر الدوسري")} className="w-[144px] sm:w-[176px]" />
        </Link>
        <div className="flex items-center gap-2 justify-self-end">
          <Link
            href="/search"
            aria-label={t("البحث")}
            aria-current={onSearch ? "page" : undefined}
            className={`${iconBtn} ${onSearch ? "text-gold" : "text-muted hover:text-text"}`}
          >
            <SearchIcon className="h-5 w-5" />
          </Link>
          <LangSwitch className={`${iconBtn} w-auto px-3 text-sm font-semibold text-muted hover:text-text md:w-auto`} />
          <ThemeToggle className={`${iconBtn} text-muted hover:text-text`} />
        </div>
      </div>

    </header>
  );
}
