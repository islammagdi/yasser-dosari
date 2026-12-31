import { InstallPrompt } from "@/components/InstallPrompt";
import { WelcomeSheet } from "@/components/WelcomeSheet";
import { SplashMarkup, SplashScreen, splashInitScript } from "@/components/SplashScreen";
import { KeepHtmlState } from "@/components/KeepHtmlState";
import { ListenEndPrompt } from "@/components/ListenEndPrompt";
import { NotificationsBanner } from "@/components/NotificationsBanner";
import { PlayerBar } from "@/components/PlayerBar";
import { MobileTabBar } from "@/components/MobileTabBar";
import { RadioPresence } from "@/lib/useRadioLive";
import { PlayerProvider } from "@/components/PlayerProvider";
import { SyncProvider } from "@/components/SyncProvider";
import { RegisterSW } from "@/components/RegisterSW";
import { VersionWatch } from "@/components/VersionWatch";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteHeaderClassic } from "@/components/SiteHeaderClassic";
import { MobileTabBarRamadan } from "@/components/MobileTabBarRamadan";
import { themeInitScript } from "@/components/ThemeToggle";
import { Toaster } from "./Toaster";
import { seasonInitScript, type SeasonMode } from "@/lib/season";
import { AdminShortcut } from "@/components/AdminShortcut";
import { DomainMove } from "@/components/DomainMove";
import { MediaGuard } from "@/components/MediaGuard";
import { Analytics } from "@/components/Analytics";
import { BackButton } from "@/components/BackButton";
import { MobileBack } from "@/components/MobileBack";
import { LangProvider } from "@/lib/i18n/client";
import { dirOf, makeL, type Lang } from "@/lib/i18n";
import { fontVars } from "@/lib/fonts";
import { OfflineBar } from "@/components/OfflineBar";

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
        {/* شاشة البداية في التطبيق المثبّت: لازم تتقرر قبل أول رسم */}
        <script dangerouslySetInnerHTML={{ __html: splashInitScript }} />
      </head>
      <body>
        <SplashMarkup role={t("إمام وخطيب المسجد الحرام")} caption={t("وكل استماع هنا أثرٌ طيب نرجو أن يبقى.")} />
        <SplashScreen />
        <KeepHtmlState scripts={[themeInitScript, seasonInitScript(seasonMode)]} />
        <LangProvider lang={lang}>
          <div aria-hidden className="ambient" />
          <RegisterSW />
          <VersionWatch />
          <Analytics />
          <PlayerProvider>
            <SyncProvider>
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-30 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
            >
              {t("تخطَّ إلى المحتوى")}
            </a>
            {/* الوضع العادي: الهيدر من md وفوق بس (الموبايل زي التطبيق: كل صفحة ليها رأسها والتنقل من التابات تحت).
                رمضان: هيدر رمضان على كل المقاسات. واحد بس بيظهر حسب data-season (globals.css) */}
            <div className="season-regular max-md:hidden md:contents">
              <SiteHeaderClassic />
            </div>
            <div className="season-ramadan contents">
              <SiteHeader />
            </div>
            <main id="main" className="mx-auto w-full max-w-page px-4 pb-[calc(8rem+var(--tabbar))] pt-6 sm:px-6 sm:pt-10">
              <BackButton />
              <MobileBack />
              <MediaGuard />
              <DomainMove />
              <OfflineBar />
              <div className="max-md:hidden">
                <NotificationsBanner />
              </div>
              {children}
            </main>
            <div className="max-md:hidden md:contents">
              <SiteFooter lang={lang} />
            </div>
            <AdminShortcut />
            <PlayerBar />
            <div className="season-regular contents">
              <MobileTabBar />
            </div>
            <div className="season-ramadan contents">
              <MobileTabBarRamadan />
            </div>
            <RadioPresence />
            <InstallPrompt />
            <WelcomeSheet />
            <ListenEndPrompt />
            <Toaster />
            </SyncProvider>
          </PlayerProvider>
        </LangProvider>
      </body>
    </html>
  );
}
