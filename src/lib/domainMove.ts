"use client";

import { OLD_HOST } from "@/lib/site";
import { fromCode, toCode } from "@/lib/transfer";
import { enableWirdReminder, enablePush, pushState, wirdReminderTime, type PushState } from "@/lib/push/client";
import type { SavedItem } from "@/lib/offline";

/**
 * نقل الموقع من yasser-dosari.vercel.app للدومين الجديد، من غير ما الزائر يخسر بياناته.
 *
 * المتصفح بيحفظ بيانات كل دومين لوحده، فالختمة والمفضلة والورد وغيرهم متسجلين على الرابط القديم.
 * لما الزائر يفتح الرابط القديم:
 *   ١) بنجمّع كل مفاتيح yd- ونضغطها (نفس كود «نقل البيانات لجهاز تاني»).
 *   ٢) بنحوّله على نفس الصفحة في الدومين الجديد، والبيانات بعد علامة # (الجزء ده مبيتبعتش للسيرفر خالص).
 *   ٣) الدومين الجديد بيكتبها عنده، ويشيلها من الرابط، ويعيد تحميل الصفحة عشان كل حاجة تقراها.
 * بعد كده أي زيارة للرابط القديم بتتحوّل على طول من غير بيانات (عشان مانكتبش نسخة قديمة فوق الجديدة).
 *
 * التحويل بيشتغل بس لما NEXT_PUBLIC_SITE_URL يبقى دومين غير الرابط القديم، فده المفتاح اللي بيشغّل النقل.
 */

const HASH = "#yd-move=";
/** على الرابط القديم: الزائر اتنقل خلاص (وإمتى) */
const MOVED_KEY = "yd-moved-out";
/** على الدومين الجديد: فيه رسالة «اتنقلنا» لسه الزائر ماقفلهاش */
export const NOTICE_KEY = "yd-move-notice";
/** على الدومين الجديد: التلاوات اللي كانت محفوظة من غير نت على الرابط القديم، ومحتاجة تتحفظ تاني */
export const OFFLINE_PENDING_KEY = "yd-move-offline";
/** على الدومين الجديد: اشتراك الإشعارات القديم (endpoint)، شغال لحد ما الزائر يفعّلها هنا */
export const OLD_PUSH_KEY = "yd-move-push";
/** على الدومين الجديد: الموقع كان متثبّت على الشاشة الرئيسية من الرابط القديم */
export const WAS_INSTALLED_KEY = "yd-move-installed";

/** المفاتيح اللي مبتتنقلش زي ما هي */
const SKIP = new Set([MOVED_KEY, "yd-offline-v1", "yd-push-banner-dismissed", "yd-install-dismissed"]);

/** الدومين الجديد، لو النقل متفعّل */
export function moveTarget(): string | null {
  const url = process.env.NEXT_PUBLIC_SITE_URL;
  if (!url || typeof window === "undefined") return null;
  try {
    const u = new URL(url);
    return u.host !== OLD_HOST ? u.origin : null;
  } catch {
    return null;
  }
}

/** إحنا على الرابط القديم والنقل متفعّل؟ (الـ preview بتاع Vercel ليه روابط تانية، فمبيتأثرش) */
export const onOldHost = () => typeof window !== "undefined" && window.location.host === OLD_HOST && !!moveTarget();

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const here = () => window.location.pathname + window.location.search;

function read(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

/** على الرابط القديم: بيجمّع البيانات ويحوّل الزائر. بيرجع false لو ماقدرش (يفضل على القديم) */
export async function moveOut(): Promise<boolean> {
  const target = moveTarget();
  if (!target) return false;
  // من غير نت: الصفحة جاية من الكاش، والتحويل هيفتح صفحة خطأ
  if (!navigator.onLine) return false;

  // اتنقل قبل كده: تحويل بس، من غير بيانات
  if (read(MOVED_KEY)) {
    window.location.replace(target + here());
    return true;
  }

  const data: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("yd-") && !SKIP.has(k)) data[k] = localStorage.getItem(k) ?? "";
    }
  } catch {
    /* التخزين مقفول: نحوّل من غير بيانات */
  }

  // التلاوات المحفوظة من غير نت: الملفات نفسها متتنقلش (كبيرة)، فبننقل القايمة عشان تتحفظ تاني بضغطة
  const offline = read("yd-offline-v1");
  if (offline && offline !== "[]") data[OFFLINE_PENDING_KEY] = offline;

  // الإشعارات: الاشتراك القديم بيفضل شغال، وبنحتفظ بيه عشان نلغيه لما الزائر يفعّلها على الجديد (من غير ما توصله مرتين)
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) data[OLD_PUSH_KEY] = sub.endpoint;
  } catch {
    /* تجاهل */
  }
  if (isStandalone()) data[WAS_INSTALLED_KEY] = "1";

  let code = "";
  if (Object.keys(data).length) {
    try {
      code = await toCode({ v: 1, at: new Date().toISOString(), data });
    } catch {
      code = "";
    }
  }
  try {
    localStorage.setItem(MOVED_KEY, new Date().toISOString());
  } catch {
    /* تجاهل */
  }
  window.location.replace(target + here() + (code ? HASH + code : ""));
  return true;
}

/** فيه بيانات مهمة على الجهاز ده (مش مجرد إعدادات)؟ */
function hasOwnData(): boolean {
  const meaningful = ["yd-favorites-v1", "yd-playlists-v1", "yd-khatma-v1", "yd-wird-v2", "yd-wird-v1", "yd-progress-v1", "yd-reading-v1", "yd-offline-v1"];
  return meaningful.some((k) => {
    const v = read(k);
    return v && v !== "[]" && v !== "{}" && v !== "null";
  });
}

/**
 * على الدومين الجديد: لو الرابط فيه بيانات جاية من القديم، بيكتبها ويعيد التحميل.
 * لو الزائر عنده بيانات هنا أصلًا (فتح الدومين الجديد قبل كده)، بنكمّل الناقص بس ومنكتبش فوق اللي عنده.
 */
export async function moveIn(): Promise<boolean> {
  if (!window.location.hash.startsWith(HASH)) return false;
  const code = window.location.hash.slice(HASH.length);
  // نشيل البيانات من الرابط على طول، عشان متتنسخش لو الزائر شارك الرابط
  history.replaceState(history.state, "", here());
  const backup = await fromCode(code);
  if (!backup) return false;
  const fillOnly = hasOwnData();
  try {
    for (const [k, v] of Object.entries(backup.data)) {
      if (!k.startsWith("yd-") || typeof v !== "string" || k === "yd-offline-v1") continue;
      if (fillOnly && localStorage.getItem(k) !== null) continue;
      localStorage.setItem(k, v);
    }
    localStorage.setItem(NOTICE_KEY, "1");
  } catch {
    return false;
  }
  // كل الـ hooks قرت التخزين وهو فاضي، فبنعيد التحميل عشان تشوف البيانات
  window.location.replace(here());
  return true;
}

// ---------- بعد النقل (على الدومين الجديد) ----------

export function pendingOffline(): SavedItem[] {
  try {
    const v = JSON.parse(read(OFFLINE_PENDING_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x?.rec?.id && x?.url) : [];
  } catch {
    return [];
  }
}

/** رابط التلاوة على دومين الصوتيات الحالي (الرابط القديم ممكن يكون r2.dev) */
export function currentAudioUrl(oldUrl: string): string {
  const base = (process.env.NEXT_PUBLIC_AUDIO_BASE ?? "").replace(/\/$/, "");
  if (!base) return oldUrl;
  try {
    return base + new URL(oldUrl).pathname;
  } catch {
    return oldUrl;
  }
}

export const oldPushEndpoint = () => read(OLD_PUSH_KEY);

/**
 * تفعيل الإشعارات على الدومين الجديد: اشتراك جديد، ونقل تذكير الورد لو كان متظبط،
 * وبعدين إلغاء الاشتراك القديم عشان الإشعار ميوصلش مرتين.
 */
export async function movePush(): Promise<PushState> {
  const old = oldPushEndpoint();
  const time = wirdReminderTime();
  const state = time ? await enableWirdReminder(time) : await enablePush();
  if (state !== "on") return state;
  if (old) {
    const body = JSON.stringify({ endpoint: old });
    const headers = { "Content-Type": "application/json" };
    await fetch("/api/push/unsubscribe", { method: "POST", headers, body }).catch(() => {});
    if (time) await fetch("/api/push/wird", { method: "DELETE", headers, body }).catch(() => {});
  }
  try {
    localStorage.removeItem(OLD_PUSH_KEY);
  } catch {
    /* تجاهل */
  }
  return "on";
}

export { pushState };
