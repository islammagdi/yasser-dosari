import type { Recording } from "@/types";

/** رقم واحد من التاريخ الهجري عشان المقارنة (التراويح: الليلة مكان اليوم في رمضان) */
function hijriKey(r: Recording): number {
  if (!r.hijriYear) return 0;
  const month = r.hijriMonth ?? (r.night ? 9 : 0);
  const day = r.hijriDay ?? r.night ?? 0;
  return r.hijriYear * 10000 + month * 100 + day;
}

/** المضاف حديثًا الأول (بتاريخ الإضافة)، ولو متساوي فالأحدث بتاريخ الصلاة */
export function newestAdded(list: Recording[]): Recording[] {
  return [...list].sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? "") || hijriKey(b) - hijriKey(a));
}

/** الأحدث بتاريخ الصلاة الهجري، ولو متساوي بتاريخ الإضافة (آخر صلوات الشيخ) */
const PRAYER_TIME: Record<string, number> = { fajr: 0, eid: 1, istisqa: 2, kusuf: 3, khusuf: 4, jumuah: 5, maghrib: 6, isha: 7 };
export function newestPrayed(list: Recording[]): Recording[] {
  const time = (r: Recording) => (r.prayer ? (PRAYER_TIME[r.prayer] ?? 0) : 0);
  return [...list].sort((a, b) => hijriKey(b) - hijriKey(a) || time(b) - time(a) || (b.addedAt ?? "").localeCompare(a.addedAt ?? ""));
}
