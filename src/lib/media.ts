"use client";

import { useEffect, useState } from "react";

/**
 * دومين الصوتيات والمقتطفات الاحتياطي.
 *
 * الملفات على media.dosari-quran.com، بس فيه نتات (DNS بتاع بعض مزوّدي الخدمة) لسه مش شايفة
 * الدومين ده، فالفيديو أو الصوت بيفضل يلف من غير ما يشتغل. نفس الـ bucket ليه رابط r2.dev،
 * فلو الدومين الأساسي ما ردّش بنجيب الملفات من هناك لوحدنا.
 *
 * الرابط ده لازم يفضل متفعّل في إعدادات الـ bucket (Public Development URL)، حتى بعد ما كل حاجة تستقر.
 */
const PRIMARY = (process.env.NEXT_PUBLIC_AUDIO_BASE ?? "").replace(/\/$/, "");
const FALLBACK = (process.env.NEXT_PUBLIC_MEDIA_FALLBACK || "https://pub-449694a521b547fb83e2c2da1f2d5e23.r2.dev").replace(/\/$/, "");

const KEY = "yd-media-fallback";
/** لو الدومين الأساسي وقع، بنفضل على الاحتياطي ٦ ساعات وبعدين نجرّب تاني */
const KEEP_MS = 6 * 3600_000;
const EVENT = "yd-media-fallback";

let active: boolean | null = null;

function enabled() {
  return !!PRIMARY && !!FALLBACK && PRIMARY !== FALLBACK && /^https?:\/\//.test(PRIMARY);
}

/** إحنا على الاحتياطي دلوقتي؟ */
export function onFallback(): boolean {
  if (!enabled() || typeof window === "undefined") return false;
  if (active === null) {
    try {
      const at = Number(localStorage.getItem(KEY));
      active = !!at && Date.now() - at < KEEP_MS;
    } catch {
      active = false;
    }
  }
  return active;
}

/** الدومين الأساسي ما ردّش: كل الملفات من هنا ورايح من الاحتياطي */
export function mediaFailed() {
  if (!enabled() || onFallback()) return;
  active = true;
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* تجاهل */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** الرابط على الاحتياطي، لو كان على الدومين الأساسي (وإلا null) */
export function toFallback(url: string): string | null {
  if (!enabled() || !url.startsWith(PRIMARY + "/")) return null;
  return FALLBACK + url.slice(PRIMARY.length);
}

/** الرابط اللي نشغّل بيه دلوقتي: زي ما هو، أو على الاحتياطي لو الأساسي واقع */
export function mediaUrl(url: string): string;
export function mediaUrl(url: string | undefined): string | undefined;
export function mediaUrl(url: string | undefined) {
  if (!url || !onFallback()) return url;
  return toFallback(url) ?? url;
}

/** الرابط ده على الدومين الأساسي؟ (يعني لو فشل، فيه احتياطي نجرّبه) */
export const onPrimary = (url: string | null | undefined) => !!url && enabled() && url.startsWith(PRIMARY + "/");

/** بيرجّع true لما نقلب للاحتياطي، عشان المكونات تعيد الرسم بالروابط الجديدة */
export function useMediaFallback(): boolean {
  const [fb, setFb] = useState(false);
  useEffect(() => {
    setFb(onFallback());
    const on = () => setFb(true);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return fb;
}

let probed = false;
/**
 * مرة في كل فتحة للموقع: بنسأل الدومين الأساسي (طلب صغير جدًا). لو ما ردّش في ٦ ثواني نقلب للاحتياطي.
 * ولو كنا على الاحتياطي من فتحة قبل كده والأساسي رجع، بنرجعله.
 */
export async function probeMedia() {
  if (probed || !enabled()) return;
  probed = true;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 6000);
  try {
    // no-cors: مش محتاجين نقرا الرد، بس نعرف إن السيرفر وصلنا
    await fetch(`${PRIMARY}/manifest.json`, { method: "HEAD", mode: "no-cors", cache: "no-store", signal: ctrl.signal });
    if (onFallback()) {
      active = false;
      try {
        localStorage.removeItem(KEY);
      } catch {
        /* تجاهل */
      }
    }
  } catch {
    if (navigator.onLine) mediaFailed();
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * أي صورة من الدومين الأساسي فشلت (غلاف تلاوة مثلًا): نجيبها من الاحتياطي، ونقلب كل حاجة عليه.
 * بيتسمع على مستوى الصفحة كلها (capture) لإن حدث الخطأ بتاع الصور مبيطلعش لفوق.
 */
export function watchMediaErrors(): () => void {
  const onError = (e: Event) => {
    const el = e.target;
    if (!(el instanceof HTMLImageElement)) return;
    const alt = toFallback(el.currentSrc || el.src);
    if (!alt) return;
    if (navigator.onLine) mediaFailed();
    el.removeAttribute("srcset");
    el.src = alt;
  };
  window.addEventListener("error", onError, true);
  return () => window.removeEventListener("error", onError, true);
}
