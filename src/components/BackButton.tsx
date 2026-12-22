"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useL } from "@/lib/i18n/client";

/**
 * زرار «رجوع» للموقع لما يكون متثبت كتطبيق على اللابتوب/الديسكتوب.
 * نافذة التطبيق ملهاش شريط متصفح ولا زرار Back، والموبايل عنده زرار رجوع من النظام، فبيظهر بس لما:
 *  - الموقع شغال كتطبيق (display-mode: standalone)
 *  - والجهاز بماوس (hover + pointer: fine) يعني لابتوب/ديسكتوب مش موبايل أو تابلت
 *  - وفيه صفحة قبل دي جوه التطبيق نرجعلها
 * الضغط بيعمل history.back() فبيرجع للصفحة اللي قبلها بالظبط في الـ stack (ومكان السكرول بتاعها).
 */
export function BackButton() {
  const { t } = useL();
  const router = useRouter();
  const pathname = usePathname();

  const [eligible, setEligible] = useState(false);
  const [depth, setDepth] = useState(0);
  const lastPath = useRef<string | null>(null);
  const popped = useRef(false);

  // تطبيق متثبت + ماوس؟ (بيتحدّث لو اتغيّر، مثلًا شاشة لمس اتوصلت أو النافذة اتفتحت في المتصفح)
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setEligible(standalone.matches && mouse.matches);
    update();
    standalone.addEventListener("change", update);
    mouse.addEventListener("change", update);
    return () => {
      standalone.removeEventListener("change", update);
      mouse.removeEventListener("change", update);
    };
  }, []);

  // الرجوع (زرارنا، Alt+←، زرار الماوس الجانبي) بيطلع popstate قبل ما المسار يتغيّر
  useEffect(() => {
    const onPop = () => {
      popped.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // عدّاد الصفحات اللي ورانا: تنقّل جديد +١، رجوع −١
  useEffect(() => {
    if (lastPath.current === null) {
      lastPath.current = pathname;
      return;
    }
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (popped.current) setDepth((d) => Math.max(0, d - 1));
    else setDepth((d) => d + 1);
    popped.current = false;
  }, [pathname]);

  if (!eligible || depth === 0) return null;

  // أقل من ١٢٨٠px الموقع بشكل الموبايل، وفيه رجوع لوحده (MobileBack ورجوع الصفحات نفسها)
  return (
    <div className="mb-4 flex max-xl:hidden">
      <button
        type="button"
        onClick={() => router.back()}
        className="glass-card inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium text-text transition-colors hover:bg-fg/5"
      >
        {/* عربي: السهم لليمين (اتجاه الرجوع في RTL)، إنجليزي: لليسار */}
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 ltr:rotate-180" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
        {t("رجوع")}
      </button>
    </div>
  );
}
