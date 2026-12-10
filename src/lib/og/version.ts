import type { Recording } from "@/types";

export const OG_SIZE = { width: 1200, height: 630 };

/** زوّد الرقم ده لو غيّرت شكل صورة المشاركة، عشان كل الصور تتولد من جديد */
const DESIGN = 1;

/**
 * بصمة قصيرة للحاجات اللي بتظهر في صورة المشاركة.
 * بتدخل في رابط الصورة واسم ملفها على R2: لو العنوان أو التاريخ اتعدّل، الرابط بيتغير والصورة بتتولد من جديد.
 */
export function ogVersion(r: Recording): string {
  const src = JSON.stringify([DESIGN, r.category, r.title, r.subtitle ?? "", r.night ?? "", r.hijriDay ?? "", r.hijriMonth ?? "", r.surah ?? ""]);
  // FNV-1a (32 bit)
  let h = 0x811c9dc5;
  for (let i = 0; i < src.length; i++) {
    h ^= src.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** رابط صورة المشاركة لتسجيل (بيعدّي على /api/og اللي بيجيبها من R2 أو يولّدها أول مرة بس) */
export function ogImagePath(r: Recording): string {
  return `/api/og/${r.category}/${encodeURIComponent(r.id)}?v=${ogVersion(r)}`;
}
