/**
 * إرسال حدث للإحصائيات من المتصفح. مفيش أي بيانات شخصية:
 * السيرفر بيحسب الزائر من بصمة يومية متشفّرة (بتتغير كل يوم)، ومش بيخزن IP ولا كوكيز.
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
  | { type: "search" };

/** مصدر الزيارة بيتبعت مع أول صفحة بس (الـ referrer بيفضل هو هو وإنت بتتنقل جوه الموقع) */
let refSent = false;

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

function flush() {
  if (timer !== undefined) {
    window.clearTimeout(timer);
    timer = undefined;
  }
  if (!queue.length) return;
  const body = JSON.stringify({ events: queue });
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
    let ref: string | undefined;
    if (e.type === "pageview" && !refSent) {
      refSent = true;
      ref = document.referrer || "direct";
    }
    queue.push({
      ...e,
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
