/**
 * إرسال حدث للإحصائيات من المتصفح. مفيش أي بيانات شخصية ولا IP:
 * المتصفح بيعمل لنفسه رقم عشوائي مرة واحدة (yd-vid-v1) ملوش علاقة بالزائر، وبيبعته مع الأحداث،
 * فنفس المتصفح بيتعدّ مرة واحدة طول الأسبوع والشهر حتى لو غيّر الشبكة.
 * ولو أجهزته مربوطة (المزامنة)، بيبعت كمان بصمة متشفّرة من رقم المجموعة، عشان الأجهزة المربوطة تتعدّ شخص واحد.
 */
export type StatEvent =
  | { type: "pageview" }
  | { type: "play"; id: string; title?: string }
  | { type: "clip_view"; id: string; title?: string }
  | { type: "clip_share"; id: string }
  | { type: "clip_download"; id: string }
  | { type: "share"; id?: string }
  | { type: "save_offline"; id: string }
  | { type: "install" }
  | { type: "push_subscribe" }
  | { type: "follow_ig" }
  | { type: "follow_wa" }
  | { type: "search" }
  /** الحتت اللي اتسمعت من التلاوة (من ٥٠)، و s=1 مع أول دفعة في الاستماع ده */
  | { type: "heat"; id: string; b: number[]; s?: 1 };

/** مصدر الزيارة بيتبعت مع أول صفحة بس (الـ referrer بيفضل هو هو وإنت بتتنقل جوه الموقع) */
let refSent = false;

/**
 * مصدر الزيارة كلها (لحد ما التاب يتقفل): بيتبعت مع كل تشغيل، عشان نعرف أنهي مصدر بيجيب ناس بتسمع.
 * وأول صفحة في الزيارة بتتعلّم «صفحة دخول».
 */
const SRC_KEY = "yd-src";

/**
 * مصدر متعلّم في الرابط نفسه: ?src=instagram أو ?src=story أو utm_source=...
 * بيغلب الـ referrer، لإن تطبيقات زي إنستجرام وواتساب مبتبعتش referrer أو بتبعت واحد عام،
 * فمن غيره زيارات البايو والستوري بتتحسب «مباشر».
 */
const TAG_PARAMS = ["src", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
function tagged(): string | null {
  try {
    const q = new URLSearchParams(location.search);
    const v = (q.get("src") ?? q.get("utm_source") ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);
    return v ? `src:${v}` : null;
  } catch {
    return null;
  }
}

/** بعد ما المصدر يتسجّل، بنشيله من الرابط: عشان لو الزائر نسخ الرابط وبعته لحد، الزيارة الجديدة متتحسبش على إنستجرام */
function stripTags() {
  try {
    const url = new URL(location.href);
    let changed = false;
    for (const p of TAG_PARAMS) {
      if (url.searchParams.has(p)) {
        url.searchParams.delete(p);
        changed = true;
      }
    }
    if (changed) history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  } catch {
    /* مش مهم */
  }
}

function session(): { src?: string; land: boolean } {
  try {
    let src = sessionStorage.getItem(SRC_KEY);
    const land = src === null;
    if (land) {
      src = tagged() ?? (document.referrer || "direct");
      sessionStorage.setItem(SRC_KEY, src);
    }
    return { src: src ?? undefined, land };
  } catch {
    return { land: false };
  }
}

/**
 * الأحداث بتتجمع في المتصفح وتتبعت مع بعض في طلب واحد، بدل طلب لكل صفحة ولكل تشغيل
 * (كل طلب = تشغيل function على Vercel). بتتبعت لما:
 * - يعدّي ٢٠ ثانية من أول حدث في الدفعة، أو
 * - الدفعة توصل ٢٠ حدث، أو
 * - الزائر يقفل الصفحة أو يروح لتاب/تطبيق تاني (sendBeacon بيوصل حتى لو الصفحة بتتقفل)
 */
const FLUSH_MS = 20_000;
const MAX_BATCH = 20;
let queue: Record<string, unknown>[] = [];
let timer: number | undefined;
let listening = false;

const VID_KEY = "yd-vid-v1";
let vid: string | null | undefined;
/** رقم المتصفح العشوائي: بيتعمل أول مرة ويفضل زي ما هو */
function visitorId(): string | null {
  if (vid !== undefined) return vid;
  try {
    vid = localStorage.getItem(VID_KEY);
    if (!vid || !/^[A-Za-z0-9_-]{16,32}$/.test(vid)) {
      const a = crypto.getRandomValues(new Uint8Array(16));
      vid = btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      localStorage.setItem(VID_KEY, vid);
    }
  } catch {
    vid = null; // التخزين مقفول (تصفح خفي مثلًا): السيرفر بيرجع للبصمة اليومية
  }
  return vid;
}

/** بصمة الأجهزة المربوطة: SHA-256 من رقم المجموعة (الرقم السري نفسه مبيطلعش من المتصفح) */
let pid: string | null = null;
let pidFor: string | null = null;
function refreshPersonId() {
  try {
    const g = (JSON.parse(localStorage.getItem("yd-sync-v1") ?? "null") as { g?: string | null } | null)?.g ?? null;
    if (g === pidFor) return;
    pidFor = g;
    pid = null;
    if (!g || !crypto.subtle) return;
    void crypto.subtle.digest("SHA-256", new TextEncoder().encode(`yd-person|${g}`)).then((buf) => {
      if (pidFor === g) pid = Array.from(new Uint8Array(buf).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
    });
  } catch {
    pid = null;
  }
}

function flush() {
  if (timer !== undefined) {
    window.clearTimeout(timer);
    timer = undefined;
  }
  if (!queue.length) return;
  const body = JSON.stringify({ events: queue, v: visitorId() ?? undefined, p: pid ?? undefined });
  queue = [];
  try {
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/t", blob)) {
      void fetch("/api/t", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
    }
  } catch {
    /* الإحصائيات عمرها ما توقّف الموقع */
  }
}

export function track(e: StatEvent): void {
  if (typeof window === "undefined") return;
  if (location.pathname.startsWith("/admin")) return;
  try {
    refreshPersonId();
    let ref: string | undefined;
    if (e.type === "pageview" && !refSent) {
      refSent = true;
      ref = tagged() ?? (document.referrer || "direct");
    }
    const s = e.type === "pageview" || e.type === "play" ? session() : null;
    if (e.type === "pageview") stripTags();
    queue.push({
      ...e,
      ...(e.type === "pageview" && s?.land && { land: 1 }),
      ...(e.type === "play" && s?.src && { src: s.src }),
      path: location.pathname,
      pageTitle: document.title,
      ref,
      w: window.innerWidth,
      lang: document.documentElement.lang,
    });
    if (!listening) {
      listening = true;
      document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
      window.addEventListener("pagehide", flush);
    }
    if (queue.length >= MAX_BATCH) flush();
    else if (timer === undefined) timer = window.setTimeout(flush, FLUSH_MS);
  } catch {
    /* الإحصائيات عمرها ما توقّف الموقع */
  }
}
