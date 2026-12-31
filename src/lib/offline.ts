"use client";

import { useCallback, useEffect, useState } from "react";
import type { Recording } from "@/types";

/**
 * التلاوات المحفوظة للاستماع بدون إنترنت.
 * الملف نفسه في Cache Storage (الـ service worker بيشغّله من هناك)، وبياناته في localStorage عشان تتعرض.
 */
const AUDIO_CACHE = "yd-audio-v1";
const KEY = "yd-offline-v1";
const EVENT = "yd-offline-change";

export interface SavedItem {
  rec: Recording;
  url: string;
  size: number;
  savedAt: string;
}

/**
 * علامة في رابط التلاوة المحفوظة: الـ service worker بيتدخّل في الطلبات اللي عليها العلامة دي بس،
 * والتلاوات العادية بتتحمّل من السيرفر مباشرة من غير ما تعدّي عليه.
 */
export const OFFLINE_FLAG = "yd-offline=1";

/** مسار الملف من غير الدومين: نفس التلاوة لو الدومين اتغيّر (من r2.dev لدومين خاص مثلًا) */
function filePath(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

/**
 * رابط التشغيل: لو التلاوة محفوظة بنشغّلها من الجهاز، وإلا الرابط زي ما هو.
 * المقارنة بالمسار مش بالرابط كله، وبنرجّع الرابط اللي اتحفظ بيه الملف،
 * عشان التلاوات اللي اتحفظت قبل تغيير دومين الصوتيات تفضل شغالة من غير نت.
 */
export function playbackUrl(url: string): string {
  if (typeof window === "undefined") return url;
  const path = filePath(url);
  const saved = read().find((x) => x.url === url) ?? read().find((x) => filePath(x.url) === path);
  if (!saved) return url;
  return saved.url + (saved.url.includes("?") ? "&" : "?") + OFFLINE_FLAG;
}

export const canSaveOffline = (r: Recording) =>
  typeof window !== "undefined" && "caches" in window && "serviceWorker" in navigator && !r.youtubeId && !!r.audioUrl;

function read(): SavedItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function write(list: SavedItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* تجاهل */
  }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * النسخة الخفيفة من التلاوة (صوت مونو بجودة أقل، حوالي ربع/تلت الحجم) اللي سكريبت scripts/lite-audio.mjs بيعملها:
 * نفس مسار الملف جوه lite/ وامتداده .m4a.
 * مثال: https://media.dosari-quran.com/fard/abc.mp3 ← https://media.dosari-quran.com/lite/fard/abc.m4a
 */
export function liteUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/\.[a-z0-9]+$/i.test(u.pathname) || u.pathname.startsWith("/lite/")) return null;
    u.pathname = "/lite" + u.pathname.replace(/\.[a-z0-9]+$/i, ".m4a");
    u.search = "";
    return u.href;
  } catch {
    return null;
  }
}

/** بيحمّل الملف ويحفظه، وبيبلّغ بنسبة التحميل */
export async function saveOffline(r: Recording, onProgress?: (pct: number) => void): Promise<void> {
  // نطلب من المتصفح ميمسحش الملفات لوحده لما المساحة تقل
  navigator.storage?.persist?.().catch(() => {});
  // من غير cache: النسخة اللي المشغّل حمّلها قبل كده مفيهاش إذن CORS، فالحفظ بيفشل لو استخدمها
  // الحفظ بياخد النسخة الخفيفة لو موجودة (أصغر بكتير وكفاية للاستماع)، ولو لسه متعملتش بياخد الأصل.
  // الملف بيتخزن على الجهاز تحت رابط الأصل نفسه، فالمشغّل والـ service worker مش محتاجين يعرفوا الفرق
  const lite = liteUrl(r.audioUrl);
  let res = lite ? await fetch(lite, { mode: "cors", cache: "no-store" }).catch(() => null) : null;
  if (!res?.ok) res = await fetch(r.audioUrl, { mode: "cors", cache: "no-store" });
  if (!res.ok || !res.body) throw new Error(`تعذّر التحميل (${res.status})`);
  const total = Number(res.headers.get("Content-Length")) || 0;
  const type = res.headers.get("Content-Type") || (res.url.endsWith(".m4a") ? "audio/mp4" : "audio/mpeg");
  // الملف بيعدّي على طول للتخزين على الجهاز وإحنا بنعدّ الحجم، من غير ما يتجمّع كله في الذاكرة
  // (ملف ٤٠ ميجا في الذاكرة كان ممكن يخلّي الموبايل يقفل الصفحة)
  let got = 0;
  const counted = res.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctrl) {
        got += chunk.length;
        if (total) onProgress?.(Math.round((got / total) * 100));
        ctrl.enqueue(chunk);
      },
    }),
  );
  const cache = await caches.open(AUDIO_CACHE);
  await cache.put(
    r.audioUrl,
    new Response(counted, { headers: { "Content-Type": type, ...(total && { "Content-Length": String(total) }), "Accept-Ranges": "bytes" } }),
  );
  write([...read().filter((x) => x.rec.id !== r.id), { rec: r, url: r.audioUrl, size: got || total, savedAt: new Date().toISOString() }]);
  // نتأكد إن صفحة المحفوظات نفسها هتفتح من غير نت
  navigator.serviceWorker?.controller?.postMessage({ type: "warm-offline", paths: window.location.pathname.startsWith("/en") ? ["/en", "/en/saved"] : ["/", "/saved"] });
}

export async function removeOffline(id: string): Promise<void> {
  const item = read().find((x) => x.rec.id === id);
  if (item) await (await caches.open(AUDIO_CACHE)).delete(item.url);
  write(read().filter((x) => x.rec.id !== id));
}

export function useOffline() {
  const [items, setItems] = useState<SavedItem[]>([]);
  useEffect(() => {
    const sync = () => setItems(read());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const isSaved = useCallback((id: string) => items.some((x) => x.rec.id === id), [items]);
  return { items, isSaved, totalSize: items.reduce((s, x) => s + x.size, 0) };
}

export const formatSize = (bytes: number, lang: "ar" | "en" = "ar") =>
  bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toFixed(1)} ${lang === "en" ? "GB" : "جيجا"}`
    : `${Math.max(1, Math.round(bytes / 1024 ** 2))} ${lang === "en" ? "MB" : "ميجا"}`;
