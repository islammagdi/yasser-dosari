import type { Metadata } from "next";
import { ramadanNights } from "@/lib/api/mock";
import { makkahPrayerTimes } from "@/lib/api/prayerTimes";
import { listRecordings } from "@/lib/cachedData";
import { expandRamadan, hijriOf, type PrayerTimes } from "@/lib/imamate";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";
import { siteUrl } from "@/lib/site";
import { RamadanSchedule, type ScheduleRow } from "@/components/RamadanSchedule";

// الحالة (عدّى، الليلة، جاي) بتتحسب في المتصفح، فساعة كفاية
export const revalidate = 3600;

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  const { t, toArabicDigits } = pageL(params);
  const h = hijriOf(new Date());
  const year = toArabicDigits(h.m > 9 ? h.y + 1 : h.y);
  const meta = pageMeta(params, "/imamate/ramadan", {
    description: t("الليالي اللي يؤم فيها الشيخ ياسر الدوسري التراويح والتهجد في المسجد الحرام، والجزء اللي هيصليه في كل ليلة."),
  });
  // «جدول صلاة التراويح» + السنة: الكلمات اللي بتتدوّر قبل رمضان وفيه
  return { ...meta, title: { absolute: t("جدول صلاة التراويح والتهجد {y} هـ | إمامة الشيخ ياسر الدوسري في الحرم", { y: year }) } };
}

export default async function RamadanSchedulePage() {
  const [schedule, taraweeh] = await Promise.all([ramadanNights(), listRecordings({ category: "taraweeh" })]);
  // رمضان الحالي، ولو خلص: اللي جاي
  const h = hijriOf(new Date());
  const year = h.m > 9 ? h.y + 1 : h.y;

  const rowsOf = (y: number, times: PrayerTimes = {}): ScheduleRow[] => {
    const withRec = new Set(taraweeh.filter((r) => r.hijriYear === y).map((r) => r.night));
    return expandRamadan(schedule.filter((n) => n.year === y), times)
      .map((s) => {
        const start = s.start ?? (s.prayer === "taraweeh" ? "21:00" : "01:30");
        return {
          night: s.ramadanNight!,
          prayer: s.prayer as ScheduleRow["prayer"],
          part: s.part!,
          start,
          startsAt: new Date(`${s.date}T${start}:00+03:00`).toISOString(),
          hasRecording: withRec.has(s.ramadanNight),
        };
      })
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  };

  let rows = rowsOf(year);
  if (rows.length) {
    // مواقيت الصلاة الحقيقية، عشان المواعيد تبقى أدق
    try {
      const dates = expandRamadan(schedule.filter((n) => n.year === year)).map((s) => s.date);
      rows = rowsOf(year, await makkahPrayerTimes(dates));
    } catch {
      /* من غير مواقيت: مواعيد تقريبية */
    }
  }
  const lastYear = Math.max(0, ...schedule.filter((n) => n.year < year).map((n) => n.year));
  const lastRows = rows.length || !lastYear ? [] : rowsOf(lastYear);

  const feed = `${siteUrl}/imamate.ics`;
  const webcal = feed.replace(/^https?:/, "webcal:");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;

  return <RamadanSchedule year={year} rows={rows} lastYear={lastYear} lastRows={lastRows} google={google} webcal={webcal} />;
}
