import type { ImamatePrayer } from "@/types";
import { addDays, hijriDayLabel, hijriOf, hijriToIso } from "@/lib/imamate";

export const WEEK_PRAYERS: ImamatePrayer[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
export const MONTHS = ["محرم", "صفر", "ربيع الأول", "ربيع الآخر", "جمادى الأولى", "جمادى الآخرة", "رجب", "شعبان", "رمضان", "شوال", "ذو القعدة", "ذو الحجة"];
export const pad = (n: number) => String(n).padStart(2, "0");
const ar = (n: number) => n.toLocaleString("ar-EG", { useGrouping: false });

/** "1448-06-07" ← ميلادي، أو null */
export function hijriIso(hijri: string): string | null {
  const [y, m, d] = hijri.split("-").map(Number);
  return hijriToIso(y, m, d);
}

/** "الجمعة، ٧ جمادى الآخرة ١٤٤٨ هـ" من تاريخ هجري */
export function labelOf(hijri: string): string {
  const iso = hijriIso(hijri);
  return iso ? hijriDayLabel(iso) : hijri;
}

/** "٧ جمادى الآخرة" بس، من غير اليوم والسنة */
export function shortLabel(hijri: string): string {
  const [, m, d] = hijri.split("-").map(Number);
  return `${ar(d)} ${MONTHS[m - 1]}`;
}

/** الهجري ← "1448-06-07" */
export const hijriKey = (h: { y: number; m: number; d: number }) => `${h.y}-${pad(h.m)}-${pad(h.d)}`;
export const hijriOfIso = (iso: string) => hijriOf(new Date(`${iso}T12:00:00Z`));

/** "٥ – ١١ جمادى الآخرة ١٤٤٨" (أو "٢٨ جمادى الأولى – ٤ جمادى الآخرة ١٤٤٨") لأسبوع بيبدأ من التاريخ ده */
export function weekRange(from: string): string {
  const iso = hijriIso(from);
  if (!iso) return from;
  const a = hijriOfIso(iso);
  const b = hijriOfIso(addDays(iso, 6));
  if (a.m === b.m) return `${ar(a.d)} – ${ar(b.d)} ${MONTHS[a.m - 1]} ${ar(b.y)}`;
  return `${ar(a.d)} ${MONTHS[a.m - 1]} – ${ar(b.d)} ${MONTHS[b.m - 1]} ${ar(b.y)}`;
}

/** "٢٠ – ٢٦ ديسمبر" بالميلادي */
export function gregRange(iso: string, days = 6): string {
  const f = (d: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ar-EG", { ...opts, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const end = addDays(iso, days);
  if (!days) return f(iso, { day: "numeric", month: "long" });
  const sameMonth = iso.slice(0, 7) === end.slice(0, 7);
  return `${f(iso, sameMonth ? { day: "numeric" } : { day: "numeric", month: "long" })} – ${f(end, { day: "numeric", month: "long" })}`;
}

/** رابط صفحة الإشعارات والنص مكتوب جاهز */
export function notifyLink(title: string, body: string, url = "/imamate"): string {
  return `/admin/notify?${new URLSearchParams({ title, body, url })}`;
}

/** فترة/جمعة عدّت، ولا دلوقتي، ولا جاية (بالميلادي بتوقيت مكة) */
export type When = "past" | "now" | "next";
export function whenOf(startIso: string | null, days: number, today: string): When {
  if (!startIso) return "past";
  if (addDays(startIso, days) < today) return "past";
  return startIso <= today ? "now" : "next";
}
