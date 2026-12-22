import { InstallPrompt } from "@/components/InstallPrompt";
import { ListenEndPrompt } from "@/components/ListenEndPrompt";
import { NotificationsBanner } from "@/components/NotificationsBanner";
import { PlayerBar } from "@/components/PlayerBar";
import { MobileTabBar } from "@/components/MobileTabBar";
import { PlayerProvider } from "@/components/PlayerProvider";
import { SyncProvider } from "@/components/SyncProvider";
import { RegisterSW } from "@/components/RegisterSW";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteHeaderClassic } from "@/components/SiteHeaderClassic";
import { MobileTabBarClassic } from "@/components/MobileTabBarClassic";
import { themeInitScript } from "@/components/ThemeToggle";
import { seasonInitScript, type SeasonMode } from "@/lib/season";
import { AdminShortcut } from "@/components/AdminShortcut";
import { DomainMove } from "@/components/DomainMove";
import { MediaGuard } from "@/components/MediaGuard";
import { Analytics } from "@/components/Analytics";
import { BackButton } from "@/components/BackButton";
import { LangProvider } from "@/lib/i18n/client";
import { dirOf, makeL, type Lang } from "@/lib/i18n";
import { fontVars } from "@/lib/fonts";

/**
 * هيكل الصفحة كله (html و body والهيدر والمشغّل والفوتر).
 * بيستخدمه app/[lang]/layout.tsx (الموقع بالعربي والإنجليزي). اللوحة ليها هيكلها في app/admin/layout.tsx.
 */
export function SiteShell({ lang, seasonMode = "auto", children }: { lang: Lang; seasonMode?: SeasonMode; children: React.ReactNode }) {
  const { t } = makeL(lang);
  return (
    <html lang={lang} dir={dirOf(lang)} suppressHydrationWarning className={fontVars}>
      {/* eslint-disable-next-line @next/next/no-head-element -- ده الـ root layout (app router)، مش pages */}
      <head>
        {/* لازم يشتغل قبل أول رسم، عشان اللي اختار الغامق ميشوفش وميض فاتح */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* وضع رمضان: بعد سكريبت الوضع، عشان لون شريط المتصفح بتاع رمضان يكسب */}
        <script dangerouslySetInnerHTML={{ __html: seasonInitScript(seasonMode) }} />
      </head>
      <body>
        <LangProvider lang={lang}>
          <div aria-hidden className="ambient" />
          <RegisterSW />
          <Analytics />
          <PlayerProvider>
            <SyncProvider>
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-30 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
            >
              {t("تخطَّ إلى المحتوى")}
            </a>
            {/* الهيدر: العادي = البرودكشن، ورمضان = تصميم رمضان. الاتنين في الصفحة وواحد بس بيظهر حسب data-season (globals.css) */}
            <div className="season-regular contents">
              <SiteHeaderClassic />
            </div>
            <div className="season-ramadan contents">
              <SiteHeader />
            </div>
            <main id="main" className="mx-auto w-full max-w-page px-4 pb-[calc(8rem+var(--tabbar))] pt-6 sm:px-6 sm:pt-10">
              <BackButton />
              <MediaGuard />
              <DomainMove />
              <NotificationsBanner />
              {children}
            </main>
            <SiteFooter lang={lang} />
            <AdminShortcut />
            <PlayerBar />
            <div className="season-regular contents">
              <MobileTabBarClassic />
            </div>
            <div className="season-ramadan contents">
              <MobileTabBar />
            </div>
            <InstallPrompt />
            <ListenEndPrompt />
            </SyncProvider>
          </PlayerProvider>
        </LangProvider>
      </body>
    </html>
  );
}
