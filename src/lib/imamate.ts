import type { ImamateFriday, ImamatePrayer, ImamateSlot, ImamateWeek, NightPart, RamadanNight } from "@/types";
import { toArabicDigits } from "./format";
import type { Lang } from "@/lib/i18n/config";

/** الدقايق بعد الأذان اللي الموعد بيفضل ظاهر فيها (الإقامة + الصلاة) */
export const AFTER_ADHAN_MIN = 40;

/** كل المواعيد بتوقيت مكة */
const MAKKAH_TZ = "Asia/Riyadh";

export const IMAMATE_PRAYER_LABELS: Record<ImamatePrayer, string> = {
  fajr: "الفجر",
  dhuhr: "الظهر",
  asr: "العصر",
  maghrib: "المغرب",
  isha: "العشاء",
  taraweeh: "التراويح",
  tahajjud: "التهجد",
  jumuah: "الجمعة",
};

/** تاريخ النهارده في مكة بصيغة "2026-11-02" */
export function makkahToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: MAKKAH_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function makkahTime(now: Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: MAKKAH_TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}

/**
 * أقرب إمامة جاية. لو الموعد فيه وقت، بتعدّي بعد الوقت ده؛ لو مفيهوش، بتعدّي بنهاية اليوم.
 * مواعيد الاحتياطي مش بتتحسب، لأن الشيخ مش أكيد هيصلي.
 */
export function nextSlot(slots: ImamateSlot[], now: Date): ImamateSlot | null {
  const today = makkahToday(now);
  const time = makkahTime(now);
  const upcoming = slots
    .filter((s) => !s.backup && (s.date > today || (s.date === today && (!s.time || s.time > time))))
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  return upcoming[0] ?? null;
}

/** الصلاة قايمة دلوقتي: من وقت الأذان (start) لحد نهاية الموعد (time)، بتوقيت مكة */
export function isNowLive(slot: ImamateSlot, now: Date): boolean {
  if (!slot.start || slot.date !== makkahToday(now)) return false;
  const t = makkahTime(now);
  return t >= slot.start && (!slot.time || t < slot.time);
}

/** "الثلاثاء، ٢٥ جمادى الأولى ١٤٤٨ هـ" بالتقويم الهجري (أم القرى) */
export function hijriDayLabel(isoDate: string, lang: Lang = "ar"): string {
  const d = new Date(`${isoDate}T12:00:00+03:00`);
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB-u-ca-islamic-umalqura-nu-latn" : "ar-SA-u-ca-islamic-umalqura-nu-arab", {
    timeZone: MAKKAH_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** عدد الأيام من النهارده (بتوقيت مكة) لحد التاريخ ده. سالب لو عدّى */
export function daysFromToday(isoDate: string, now: Date): number {
  const toUtc = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((toUtc(isoDate) - toUtc(makkahToday(now))) / 86_400_000);
}

/** "اليوم" / "غدًا" / "بعد يومين" / "بعد ٣ أيام" / "بعد ١١ يومًا" */
export function relativeDayLabel(isoDate: string, now: Date, lang: Lang = "ar"): string {
  const days = daysFromToday(isoDate, now);
  if (lang === "en") return days <= 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`;
  if (days <= 0) return "اليوم";
  if (days === 1) return "غدًا";
  if (days === 2) return "بعد يومين";
  return `بعد ${toArabicDigits(days)} ${days <= 10 ? "أيام" : "يومًا"}`;
}

// ---------- تحويل الهجري للميلادي (أم القرى) ----------

const umalqura = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  timeZone: "UTC",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

export function hijriOf(d: Date) {
  const p = Object.fromEntries(umalqura.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: parseInt(p.year, 10), m: Number(p.month), d: Number(p.day) };
}

/** "1448-05-14" هجري ← "2026-10-25" ميلادي. تقريب حسابي، وبعدين مطابقة دقيقة مع تقويم أم القرى */
export function hijriToIso(y: number, m: number, d: number): string | null {
  const jd = d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + 1948439.5 - 1;
  const approx = (jd - 2440587.5) * 86_400_000;
  for (let off = -5; off <= 5; off++) {
    const t = new Date(approx + off * 86_400_000);
    const h = hijriOf(t);
    if (h.y === y && h.m === m && h.d === d) return t.toISOString().slice(0, 10);
  }
  return null;
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export type PrayerTimes = Record<string, Partial<Record<ImamatePrayer, string>>>;

function plusMinutes(hhmm: string, mins: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const t = Math.max(0, Math.min(h * 60 + m + mins, 23 * 60 + 59));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
/** بداية الصلاة ووقت انتهاء ظهورها، من وقت الأذان. الفروض بتعدّي بعد ٤٠ دقيقة من الأذان */
function prayerTiming(prayer: ImamatePrayer, adhan: Partial<Record<ImamatePrayer, string>> = {}) {
  const a = adhan[prayer];
  return a ? { start: a, time: plusMinutes(a, AFTER_ADHAN_MIN) } : {};
}

const isFriday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() === 5;

/**
 * كل أسبوع ← ٧ أيام × صلوات الشيخ فيه (الفروض)، والاحتياطي بعلامة backup.
 * ظهر يوم الجمعة مش بيتحسب: مكانه صلاة الجمعة، وليها جدول لوحدها.
 */
export function expandWeeks(weeks: ImamateWeek[], times: PrayerTimes = {}): ImamateSlot[] {
  const slots: ImamateSlot[] = [];
  for (const w of weeks) {
    const [y, m, d] = w.from.split("-").map(Number);
    const first = hijriToIso(y, m, d);
    if (!first) continue;
    const all = [...w.prayers.map((p) => [p, false] as const), ...(w.backup ?? []).map((p) => [p, true] as const)];
    for (let i = 0; i < 7; i++) {
      const date = addDays(first, i);
      for (const [prayer, backup] of all) {
        if (prayer === "dhuhr" && isFriday(date)) continue;
        slots.push({
          id: `${date}-${prayer}${backup ? "-backup" : ""}`,
          date,
          prayer,
          ...prayerTiming(prayer, times[date]),
          weekPrayers: w.prayers,
          ...(backup && { backup: true }),
        });
      }
    }
  }
  return slots;
}

/** الجمعة: من أذان الظهر لحد ساعة بعده تقريبًا (الخطبة والصلاة) */
export function expandFridays(fridays: ImamateFriday[], times: PrayerTimes = {}): ImamateSlot[] {
  const slots: ImamateSlot[] = [];
  for (const f of fridays) {
    const [y, m, d] = f.date.split("-").map(Number);
    const date = hijriToIso(y, m, d);
    if (!date) continue;
    const adhan = times[date]?.dhuhr;
    slots.push({
      id: `${date}-jumuah${f.backup ? "-backup" : ""}`,
      date,
      prayer: "jumuah",
      ...(adhan && { start: adhan, time: plusMinutes(adhan, 60) }),
      ...(f.backup && { backup: true }),
    });
  }
  return slots;
}

export const NIGHT_PART_LABELS: Record<NightPart, string> = {
  first: "التسليمات الأولى",
  second: "التسليمتان الثانية",
  last: "التسليمات الأخيرة مع الوتر",
  witr: "التسليمة الأخيرة مع الوتر",
};
export const NIGHT_PARTS: NightPart[] = ["first", "second", "last", "witr"];

/** عدد ركعات كل جزء: إمامين ٤ + ٦، و٣ أئمة ٤ + ٤ + ٣ */
export const NIGHT_PART_RAKAT: Record<NightPart, number> = { first: 4, second: 4, last: 6, witr: 3 };

/** اسم الجزء في ليلة معيّنة: تراويح العشر الأواخر الوتر فيها بيتأجل للتهجد */
export function nightPartLabel(prayer: "taraweeh" | "tahajjud", part: NightPart, night?: number): string {
  if (part === "last" && prayer === "taraweeh" && night && night >= 21) return "التسليمات الأخيرة";
  return NIGHT_PART_LABELS[part];
}

/**
 * مواعيد تقريبية لأجزاء صلوات الليل (بتوقيت مكة):
 * - التراويح: الأولى بعد العشاء بنص ساعة، والأخيرة بعدها بحوالي ٤٥ دقيقة
 * - التهجد: بعد نص الليل، والأخيرة والوتر بتخلص قبل الفجر بحوالي ساعة
 */
function nightTiming(prayer: "taraweeh" | "tahajjud", part: NightPart, adhan: Partial<Record<ImamatePrayer, string>> = {}) {
  // [بداية، نهاية] بالدقايق من الأذان المرجعي لكل جزء
  const offsets: Record<"taraweeh" | "tahajjud", Record<NightPart, [number, number]>> = {
    taraweeh: { first: [30, 60], second: [55, 85], last: [55, 110], witr: [80, 110] },
    tahajjud: { first: [-240, -200], second: [-205, -165], last: [-205, -120], witr: [-170, -120] },
  };
  const base = prayer === "taraweeh" ? adhan.isha : adhan.fajr;
  if (!base) return {};
  const [a, b] = offsets[prayer][part];
  return { start: plusMinutes(base, a), time: plusMinutes(base, b) };
}

/**
 * ليالي رمضان ← مواعيد. "ليلة ١١" هي مساء يوم ١٠:
 * التراويح في المساء ده، والتهجد بعد نص الليل، فتاريخه الميلادي هو يوم ١١ نفسه.
 */
export function expandRamadan(nights: RamadanNight[], times: PrayerTimes = {}): ImamateSlot[] {
  const slots: ImamateSlot[] = [];
  for (const n of nights) {
    const day = hijriToIso(n.year, 9, n.night);
    if (!day) continue;
    const date = n.prayer === "taraweeh" ? addDays(day, -1) : day;
    slots.push({
      id: `${day}-${n.prayer}-${n.part}`,
      date,
      prayer: n.prayer,
      part: n.part,
      nightOf: day,
      ramadanNight: n.night,
      ramadanYear: n.year,
      ...nightTiming(n.prayer, n.part, times[date]),
    });
  }
  return slots;
}

// ---------- رمضان ----------

/** رمضان بتقويم أم القرى (بتوقيت مكة). ولتجربة الشكل: أضف ?ramadan=1 للرابط */
export function isRamadan(now: Date): boolean {
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("ramadan")) return true;
  return hijriOf(new Date(`${makkahToday(now)}T12:00:00Z`)).m === 9;
}

export const IMAMATE_PRAYER_LABELS_EN: Record<ImamatePrayer, string> = {
  fajr: "Fajr",
  dhuhr: "Dhuhr",
  asr: "Asr",
  maghrib: "Maghrib",
  isha: "Isha",
  taraweeh: "Taraweeh",
  tahajjud: "Tahajjud",
  jumuah: "Jumu'ah",
};

export function prayersList(list: ImamatePrayer[], lang: Lang = "ar"): string {
  if (lang === "en") {
    const n = list.map((p) => IMAMATE_PRAYER_LABELS_EN[p]);
    return n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}` : n.join("");
  }
  return list.map((p) => IMAMATE_PRAYER_LABELS[p]).join(" و");
}
/** "صلاة الفجر" أو "خطبة وصلاة الجمعة" */
export function prayerTitle(prayer: ImamatePrayer, lang: Lang = "ar"): string {
  if (lang === "en") return prayer === "jumuah" ? "Friday Khutbah & Prayer" : `${IMAMATE_PRAYER_LABELS_EN[prayer]} Prayer`;
  return prayer === "jumuah" ? "خطبة وصلاة الجمعة" : `صلاة ${IMAMATE_PRAYER_LABELS[prayer]}`;
}
