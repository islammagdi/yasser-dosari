import type { L } from "@/lib/i18n";
import type { Recording } from "@/types";

/**
 * ألوان كوفرز قوايم الزائر: نفس روح «مجموعات للاستماع» (غامقة والكلام فاتح عليها) + ٤ ألوان من نفس العيلة.
 * كل قايمة بتاخد لون «عشوائي» بس ثابت ليها، محسوب من الـ ID، فمبيتغيّرش كل ما الصفحة تتفتح.
 */
const TONES = [
  "from-[#1E4A3C] to-[#0F2A21]", // زمردي
  "from-[#6B4A1A] to-[#3A2810]", // دهبي
  "from-[#24384A] to-[#121D28]", // كحلي
  "from-[#4A1E2C] to-[#26101A]", // نبيتي
  "from-[#3B4A1E] to-[#1F2810]", // زيتوني
  "from-[#1E4448] to-[#0F2426]", // فيروزي غامق
  "from-[#3A2A4A] to-[#1D1426]", // بنفسجي غامق
  "from-[#5A3420] to-[#2E1A10]", // نحاسي
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export const playlistTone = (id: string) => TONES[hash(id) % TONES.length];

/** «١٢ تلاوة، ٣ ساعة و٢٠ دقيقة» */
export function listTotalLabel(items: Recording[], { t, toArabicDigits, formatDuration, recitationsLabel, comma }: L) {
  const sec = items.reduce((a, r) => a + (r.durationSec ?? 0), 0);
  const count = recitationsLabel(items.length);
  if (!sec) return count;
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  const time = h
    ? m
      ? t("{h} ساعة و{m} دقيقة", { h: toArabicDigits(h), m: toArabicDigits(m) })
      : t("{h} ساعة", { h: toArabicDigits(h) })
    : formatDuration(sec);
  return `${count}${comma}${time}`;
}

/** فلاتر صفحة القايمة: الأقسام، والمحاضرات متقسّمة لخطب جمعة ودروس */
export type PlaylistFilter = "fard" | "taraweeh" | "mushaf" | "khutbah" | "lesson" | "rare";

export const PLAYLIST_FILTERS: { key: PlaylistFilter; label: string }[] = [
  { key: "fard", label: "فروض" },
  { key: "taraweeh", label: "تراويح" },
  { key: "mushaf", label: "المصحف" },
  { key: "khutbah", label: "خطب الجمعة" },
  { key: "lesson", label: "دروس دينية" },
  { key: "rare", label: "نادرة" },
];

export function filterOf(r: Recording): PlaylistFilter {
  if (r.category === "lectures") return r.lectureType === "khutbah" ? "khutbah" : "lesson";
  return r.category;
}

/** اسم النوع اللي بيظهر في صف التلاوة */
export const filterLabel = (r: Recording) => {
  const k = filterOf(r);
  return { fard: "فرض", taraweeh: "تراويح", mushaf: "المصحف", khutbah: "خطبة جمعة", lesson: "درس ديني", rare: "نادرة" }[k];
};
