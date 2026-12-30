"use client";

import { useSyncExternalStore } from "react";
import type { Recording } from "@/types";

/**
 * «السجل»: اللي الزائر سمعه وشافه على الجهاز ده (في المتصفح بس، زي المفضلة).
 * - التلاوات: أي تلاوة من أي قسم اتسمعت فعلًا (٣٠ ثانية تشغيل على الأقل، أو نصها لو أقصر من دقيقة).
 * - المقتطفات: أي مقطع اتشاف ٣ ثواني على الأقل (ClipsFeed بيسجّله).
 * كل واحدة بتتسجل مرة واحدة بس، ولو اتسمعت تاني بتطلع لأول السجل.
 */
const REC_KEY = "yd-history-v1";
const REC_MAX = 300;
/** نفس مفتاح ClipsFeed القديم (ids بس بالترتيب)، عشان اللي اتشاف قبل التحديث يظهر في السجل */
const CLIP_KEY = "yd-clips-seen-v1";
/** وقت مشاهدة كل مقطع (المفتاح القديم مكانش فيه وقت) */
const CLIP_AT_KEY = "yd-clips-seen-at-v1";
const CLIP_MAX = 3000;

export interface HistoryEntry {
  /** آخر مرة اتسمعت */
  at: number;
  rec: Recording;
}
export interface ClipHistoryEntry {
  id: string;
  /** ٠ = اتشاف قبل ما نبدأ نسجّل الوقت */
  at: number;
}

const listeners = new Set<() => void>();
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
function emit() {
  recCache = null;
  clipCache = null;
  listeners.forEach((l) => l());
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* التخزين مش متاح */
  }
}

let recCache: HistoryEntry[] | null = null;
function loadRecs(): HistoryEntry[] {
  if (recCache) return recCache;
  const v = readJSON<HistoryEntry[]>(REC_KEY, []);
  recCache = Array.isArray(v) ? v.filter((e) => e && e.rec && e.rec.id) : [];
  return recCache;
}

let clipCache: ClipHistoryEntry[] | null = null;
function loadClips(): ClipHistoryEntry[] {
  if (clipCache) return clipCache;
  const ids = readJSON<string[]>(CLIP_KEY, []);
  const at = readJSON<Record<string, number>>(CLIP_AT_KEY, {});
  // المفتاح القديم: الأحدث في الآخر، فبنقلبه
  clipCache = (Array.isArray(ids) ? ids : []).map((id) => ({ id, at: at[id] ?? 0 })).reverse();
  return clipCache;
}

/** المشغّل بينادي دي لما التلاوة تتسمع فعلًا */
export function addListened(rec: Recording) {
  // الورد بيشغّل جزء من التسجيل: السجل بيفتكر التسجيل كله
  const { clip: _clip, ...full } = rec;
  const next = [{ at: Date.now(), rec: full as Recording }, ...loadRecs().filter((e) => e.rec.id !== rec.id)].slice(0, REC_MAX);
  write(REC_KEY, next);
  emit();
}

/** ClipsFeed بينادي دي بعد ٣ ثواني مشاهدة */
export function addSeenClip(id: string) {
  const ids = readJSON<string[]>(CLIP_KEY, []).filter((x) => x !== id);
  ids.push(id);
  const kept = ids.slice(-CLIP_MAX);
  const at = readJSON<Record<string, number>>(CLIP_AT_KEY, {});
  at[id] = Date.now();
  const keep = new Set(kept);
  write(CLIP_KEY, kept);
  write(CLIP_AT_KEY, Object.fromEntries(Object.entries(at).filter(([k]) => keep.has(k))));
  emit();
}

/** ids المقاطع اللي اتشافت (لترتيب الريل: اللي ما اتشافش الأول) */
export function seenClipIds(): string[] {
  return readJSON<string[]>(CLIP_KEY, []);
}

export function removeListened(id: string) {
  write(REC_KEY, loadRecs().filter((e) => e.rec.id !== id));
  emit();
}
export function removeSeenClip(id: string) {
  write(CLIP_KEY, readJSON<string[]>(CLIP_KEY, []).filter((x) => x !== id));
  const at = readJSON<Record<string, number>>(CLIP_AT_KEY, {});
  delete at[id];
  write(CLIP_AT_KEY, at);
  emit();
}
export function clearListened() {
  write(REC_KEY, []);
  emit();
}
export function clearSeenClips() {
  write(CLIP_KEY, []);
  write(CLIP_AT_KEY, {});
  emit();
}

const NO_RECS: HistoryEntry[] = [];
const NO_CLIPS: ClipHistoryEntry[] = [];
export function useHistory() {
  const recs = useSyncExternalStore(subscribe, loadRecs, () => NO_RECS);
  const clips = useSyncExternalStore(subscribe, loadClips, () => NO_CLIPS);
  // false في أول رسم (السيرفر)، عشان الحالة الفاضية متومضش قبل ما نقرا التخزين
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  return { recs, clips, ready };
}

// تاب تاني فتح الموقع وسجّل حاجة: نحدّث هنا كمان
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === REC_KEY || e.key === CLIP_KEY || e.key === CLIP_AT_KEY) emit();
  });
}
