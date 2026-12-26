"use client";

import { useEffect } from "react";

/**
 * شاشة البداية في التطبيق (المثبّت أو الـ APK) بس، مرة واحدة كل ما يتفتح:
 * صورة الشيخ بتطلع من العدم، وبعدها اللوجو والصفة، وبعدها «إنما الإنسان أثر، فأحسنوا أثركم»، وتختفي بهدوء.
 * الشكل نفسه بيترسم من السيرفر ومستخبي، والسكريبت اللي في <head> (splashInitScript) هو اللي بيظهره
 * قبل أول رسم، عشان الرئيسية متبانش لحظة قبل الشاشة. هنا بنشيلها بعد الحركة، أو لو دوس عليها.
 */
export const splashInitScript = `try{var s=matchMedia("(display-mode: standalone)").matches||document.referrer.indexOf("android-app://")===0;if(s&&!sessionStorage.getItem("yd-splash")){sessionStorage.setItem("yd-splash","1");document.documentElement.dataset.splash="on"}}catch(e){}`;

const SHOW_MS = 3400;
const FADE_MS = 450;

export function SplashScreen() {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.splash !== "on") return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let hideTimer = 0;
    const hide = () => {
      if (root.dataset.splash !== "on") return;
      root.dataset.splash = "leaving";
      hideTimer = window.setTimeout(() => delete root.dataset.splash, FADE_MS);
    };
    const showTimer = window.setTimeout(hide, reduced ? 700 : SHOW_MS);
    const el = document.getElementById("yd-splash");
    el?.addEventListener("click", hide);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
      el?.removeEventListener("click", hide);
    };
  }, []);
  return null;
}

/**
 * الشكل: بيترسم من السيرفر في كل صفحة ومستخبي (CSS)، ومبيظهرش غير في التطبيق.
 * بالترتيب: الصورة، اللوجو، «إمام وخطيب المسجد الحرام»، خط دهبي، وشعار الموقع وتحته سطره (زي الفوتر).
 */
export function SplashMarkup({ role, caption }: { role: string; caption: string }) {
  return (
    <div id="yd-splash" aria-hidden className="yd-splash">
      <div className="yd-splash-photo">
        {/* lazy: الصورة مبتتحمّلش خالص في المتصفح العادي (الشاشة مستخبية) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/splash-sheikh.webp" alt="" loading="lazy" decoding="async" width={540} height={720} />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo.png" alt="" loading="lazy" decoding="async" width={700} height={175} className="yd-splash-logo" />
      <p className="yd-splash-role">{role}</p>
      <span className="yd-splash-line" />
      {/* الشعار بالعربي دايمًا ومشكّل، زي الفوتر */}
      <p lang="ar" dir="rtl" className="yd-splash-phrase">
        إِنَّمَا الإنسانُ أثَرٌ، فَأَحْسِنُوا أَثَرَكُمْ
      </p>
      <p className="yd-splash-caption">{caption}</p>
    </div>
  );
}
