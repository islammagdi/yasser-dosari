import type { NightPart, RamadanNight, Recording } from "@/types";
import { expandRamadan, NIGHT_PARTS, type PrayerTimes } from "@/lib/imamate";

/**
 * صفحة الليلة: بنجمع جدول رمضان (الأجزاء اللي الشيخ صلّاها) مع تسجيلات التراويح والتهجد.
 * السنين القديمة اللي مفيهاش جدول: الليلة بتتبني من التسجيلات لوحدها.
 */

export type NightPrayer = "taraweeh" | "tahajjud";

export interface NightItem {
  prayer?: NightPrayer;
  part?: NightPart;
  recording?: Recording;
  /** للأجزاء اللي لسه تسجيلها ما نزلش: بداية الصلاة ونهايتها (ISO بتوقيت UTC) */
  startsAt?: string;
  endsAt?: string;
}

export interface NightRef {
  year: number;
  night: number;
}

const PRAYER_ORDER: Record<NightPrayer, number> = { taraweeh: 0, tahajjud: 1 };
const partOrder = (p?: NightPart) => (p ? NIGHT_PARTS.indexOf(p) : 9);
const itemOrder = (a: NightItem, b: NightItem) =>
  (a.prayer ? PRAYER_ORDER[a.prayer] : 0.5) - (b.prayer ? PRAYER_ORDER[b.prayer] : 0.5) || partOrder(a.part) - partOrder(b.part);

/** "2026-03-16" + "20:30" بتوقيت مكة ← ISO */
function makkahIso(date: string, hhmm: string): string {
  return new Date(`${date}T${hhmm}:00+03:00`).toISOString();
}

/** تسجيلات ليلة معيّنة، بترتيب إضافتها */
export function nightRecordings(all: Recording[], { year, night }: NightRef): Recording[] {
  return all
    .filter((r) => r.hijriYear === year && r.night === night)
    .sort((a, b) => (a.addedAt ?? a.date ?? "").localeCompare(b.addedAt ?? b.date ?? "") || a.id.localeCompare(b.id));
}

/**
 * أجزاء الليلة. التسجيل بيتربط بجزء من الجدول:
 * ١. لو الأدمن حدد الصلاة والجزء ← نفس الجزء بالظبط
 * ٢. لو حدد الصلاة بس ← أول جزء فاضي في الصلاة دي
 * ٣. غير كده ← أول جزء فاضي بالترتيب (التراويح قبل التهجد)
 * والتسجيلات اللي ملهاش جزء في الجدول بتتعرض لوحدها.
 */
export function nightItems(schedule: RamadanNight[], recs: Recording[], ref: NightRef, times: PrayerTimes = {}): NightItem[] {
  const sched = schedule.filter((n) => n.year === ref.year && n.night === ref.night);
  const slots = expandRamadan(sched, times);
  const items: NightItem[] = sched
    .map((n) => {
      const slot = slots.find((s) => s.prayer === n.prayer && s.part === n.part);
      // من غير مواقيت: التراويح ٩ مساءً والتهجد ١:٣٠ بعد نص الليل، تقريبًا
      const start = slot?.start ?? (n.prayer === "taraweeh" ? "21:00" : "01:30");
      const end = slot?.time ?? (n.prayer === "taraweeh" ? "22:00" : "03:00");
      const date = slot?.date ?? "";
      return {
        prayer: n.prayer,
        part: n.part,
        ...(date && { startsAt: makkahIso(date, start), endsAt: makkahIso(date, end) }),
      } satisfies NightItem as NightItem;
    })
    .sort(itemOrder);

  const left = [...recs];
  const take = (pred: (r: Recording) => boolean, slot: (r: Recording) => NightItem | undefined) => {
    for (const r of [...left]) {
      if (!pred(r)) continue;
      const it = slot(r);
      if (it) {
        it.recording = r;
        left.splice(left.indexOf(r), 1);
      }
    }
  };
  const free = (it: NightItem) => !it.recording;
  take((r) => !!r.nightPrayer && !!r.nightPart, (r) => items.find((it) => free(it) && it.prayer === r.nightPrayer && it.part === r.nightPart));
  take((r) => !!r.nightPrayer && !r.nightPart, (r) => items.find((it) => free(it) && it.prayer === r.nightPrayer));
  take((r) => !r.nightPrayer && !r.nightPart, () => items.find(free));
  for (const r of left) items.push({ prayer: r.nightPrayer, part: r.nightPart, recording: r });
  return items.sort(itemOrder);
}

/** كل الليالي اللي ليها صفحة: فيها تسجيل أو الشيخ في جدولها */
export function allNights(schedule: RamadanNight[], recs: Recording[]): NightRef[] {
  const keys = new Set<number>();
  for (const n of schedule) keys.add(n.year * 100 + n.night);
  for (const r of recs) if (r.hijriYear && r.night && r.night >= 1 && r.night <= 30) keys.add(r.hijriYear * 100 + r.night);
  return [...keys].sort((a, b) => a - b).map((k) => ({ year: Math.floor(k / 100), night: k % 100 }));
}

/**
 * الليلة اللي «الليالي» بتفتح عليها: آخر ليلة فيها تسجيل،
 * إلا لو في ليلة من الجدول بدأت ولسه تسجيلها ما نزلش (الليلة دي شغالة) ← دي.
 */
export function latestNight(schedule: RamadanNight[], recs: Recording[], now: Date): NightRef | null {
  const nights = allNights(schedule, recs);
  const withRec = nights.filter((n) => recs.some((r) => r.hijriYear === n.year && r.night === n.night));
  let best = withRec[withRec.length - 1] ?? null;
  for (const s of expandRamadan(schedule)) {
    const start = new Date(`${s.date}T${s.start ?? (s.prayer === "taraweeh" ? "21:00" : "01:30")}:00+03:00`);
    const ref = { year: s.ramadanYear!, night: s.ramadanNight! };
    if (start <= now && (!best || ref.year * 100 + ref.night > best.year * 100 + best.night)) best = ref;
  }
  return best ?? nights[nights.length - 1] ?? null;
}

/** ليلة الشيخ الجاية في الجدول (لسطر «ليلة ٢٩ بعد ...») */
export function nextScheduled(schedule: RamadanNight[], now: Date, times: PrayerTimes = {}): (NightRef & { prayer: NightPrayer; startsAt: string }) | null {
  const slots = expandRamadan(schedule, times)
    .map((s) => ({ s, at: new Date(`${s.date}T${s.start ?? (s.prayer === "taraweeh" ? "21:00" : "01:30")}:00+03:00`) }))
    .filter(({ at }) => at > now)
    .sort((a, b) => +a.at - +b.at);
  const first = slots[0];
  if (!first) return null;
  return { year: first.s.ramadanYear!, night: first.s.ramadanNight!, prayer: first.s.prayer as NightPrayer, startsAt: first.at.toISOString() };
}
