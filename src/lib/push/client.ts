"use client";
import { track } from "@/lib/stats/track";

/** الاشتراك في الإشعارات من المتصفح */

export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function keyBytes(base64: string): Uint8Array {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** لغة الصفحة: الإشعارات بتوصل بيها */
const siteLang = () => (document.documentElement.lang === "en" ? "en" : "ar");

/** المنطقة الزمنية بتاعة الجهاز: إشعار الإذاعة بيوصل على ساعته هو (٩ الصبح و٤ العصر و٨ بالليل) */
const deviceTz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

export async function pushState(): Promise<PushState> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  // الآيفون بيدعم الإشعارات بس للموقع المتثبّت على الشاشة الرئيسية
  if (!supported) return isIOS() && !standalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) syncLang(sub);
  return sub ? "on" : "off";
}

/**
 * لو الزائر مشترك ولغة الصفحة أو المنطقة الزمنية غير اللي اتسجل بيها (أو اشترك قبل ما نحفظهم)، بنبلغ السيرفر مرة واحدة،
 * عشان الإشعارات توصله بلغة الموقع اللي بيستخدمه، وإشعار الإذاعة على ساعته.
 */
const LANG_KEY = "yd-push-lang";
const syncMark = () => `${siteLang()}|${deviceTz() ?? ""}`;
function syncLang(sub: PushSubscription) {
  try {
    const lang = siteLang();
    if (localStorage.getItem(LANG_KEY) === syncMark()) return;
    localStorage.setItem(LANG_KEY, syncMark());
    fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscription: sub.toJSON(), topics: pushTopics(), lang, tz: deviceTz() }),
    }).catch(() => localStorage.removeItem(LANG_KEY));
    // تذكير الورد كمان بيتبعت بلغة الموقع
    const time = wirdReminderTime();
    if (time) postWird(sub, time).catch(() => {});
  } catch {
    /* تجاهل */
  }
}

export interface PushTopics {
  /** تلاوة جديدة اتضافت */
  recitations: boolean;
  /** قبل صلاة الشيخ في الحرم */
  imamate: boolean;
  /** ليالي رمضان */
  ramadan: boolean;
}
const TOPICS_KEY = "yd-push-topics";

/** الأنواع اللي الزائر اختارها (الافتراضي: الاتنين) */
export function pushTopics(): PushTopics {
  try {
    const v = JSON.parse(localStorage.getItem(TOPICS_KEY) ?? "null");
    if (v && typeof v.recitations === "boolean" && typeof v.imamate === "boolean") return { ramadan: true, ...v };
  } catch {
    /* تجاهل */
  }
  return { recitations: true, imamate: true, ramadan: true };
}
// الأنواع بتتختار من الإعدادات (مكتبتي ← الترس). اللي مختارش بيوصله كل حاجة

/** الزائر اختار الأنواع بنفسه قبل كده؟ (المشتركين قبل إضافة إشعار الإمامة: لأ) */
export function hasChosenTopics(): boolean {
  try {
    return localStorage.getItem(TOPICS_KEY) !== null;
  } catch {
    return true;
  }
}

/** تغيير الأنواع: بيتحفظ، ولو الجهاز مشترك بيتبعت للسيرفر */
export async function setPushTopics(topics: PushTopics): Promise<void> {
  try {
    localStorage.setItem(TOPICS_KEY, JSON.stringify(topics));
  } catch {
    /* تجاهل */
  }
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: sub.toJSON(), topics: { ...topics, chosen: true }, lang: siteLang(), tz: deviceTz() }),
  });
  if (!res.ok) throw new Error("subscribe failed");
}

export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = await navigator.serviceWorker.ready;
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) throw new Error("missing VAPID key");
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // chosen: لو اختار الأنواع قبل كده من الإعدادات، السيرفر يفضل يحترم اختياره
    body: JSON.stringify({ subscription: sub.toJSON(), topics: { ...pushTopics(), chosen: hasChosenTopics() }, lang: siteLang(), tz: deviceTz() }),
  });
  if (!res.ok) throw new Error("subscribe failed");
  track({ type: "push_subscribe" });
  try {
    localStorage.setItem(LANG_KEY, syncMark());
  } catch {
    /* تجاهل */
  }
  try {
    localStorage.setItem(TOPICS_KEY, JSON.stringify(pushTopics()));
  } catch {
    /* تجاهل */
  }
  return "on";
}

/** نوع الجهاز، عشان نوضّح خطوات إظهار الإشعار كـ popup */
export function pushPlatform(): "android" | "ios" | "other" {
  if (/Android/i.test(navigator.userAgent)) return "android";
  if (isIOS()) return "ios";
  return "other";
}

/**
 * إشعار تجربة من الجهاز نفسه (من غير سيرفر): عشان الزائر يشوف شكله،
 * ويضغط عليه ضغطة طويلة ويفعّل «الظهور على الشاشة» من إعداداته على طول.
 */
export async function testNotification(title: string, body: string): Promise<void> {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(title, {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    image: "/og.jpg",
    vibrate: [200, 100, 200],
    dir: "rtl",
    lang: "ar",
    tag: "yd-test",
    data: { url: "/" },
  } as NotificationOptions);
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await fetch("/api/push/unsubscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
    await sub.unsubscribe();
  }
  return "off";
}

// ---------- تذكير الورد اليومي ----------

const WIRD_KEY = "yd-wird-push";

/** الساعة اللي التذكير متظبط عليها على الجهاز ده، أو null */
export function wirdReminderTime(): string | null {
  try {
    return localStorage.getItem(WIRD_KEY);
  } catch {
    return null;
  }
}

/** بيفعّل الإشعارات لو مش مفعّلة، وبيظبط التذكير على الساعة دي */
export async function enableWirdReminder(time: string): Promise<PushState> {
  const state = await enablePush();
  if (state !== "on") return state;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return "off";
  await postWird(sub, time);
  localStorage.setItem(WIRD_KEY, time);
  return "on";
}

/** حفظ التذكير على السيرفر: الساعة، والمنطقة الزمنية، ولغة الموقع */
async function postWird(sub: PushSubscription, time: string): Promise<void> {
  const res = await fetch("/api/push/wird", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: sub.toJSON(), time, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: siteLang() }),
  });
  if (!res.ok) throw new Error("wird reminder failed");
}

export async function disableWirdReminder(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await fetch("/api/push/wird", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
  }
  localStorage.removeItem(WIRD_KEY);
}

// ---------- «صباحك بالإذاعة» ----------

const RADIO_KEY = "yd-radio-morning";

/** الساعة اللي «صباحك بالإذاعة» متظبط عليها على الجهاز ده، أو null */
export function radioMorningTime(): string | null {
  try {
    return localStorage.getItem(RADIO_KEY);
  } catch {
    return null;
  }
}

/** بيفعّل الإشعارات لو مش مفعّلة، وبيظبط تنبيه الصبح على الساعة دي */
export async function enableRadioMorning(time: string): Promise<PushState> {
  const state = await enablePush();
  if (state !== "on") return state;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return "off";
  const res = await fetch("/api/push/radio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: sub.toJSON(), time, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: siteLang() }),
  });
  if (!res.ok) throw new Error("radio morning failed");
  localStorage.setItem(RADIO_KEY, time);
  return "on";
}

export async function disableRadioMorning(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await fetch("/api/push/radio", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
  }
  localStorage.removeItem(RADIO_KEY);
}
