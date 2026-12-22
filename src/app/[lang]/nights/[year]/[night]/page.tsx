import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ramadanNights } from "@/lib/api/mock";
import { makkahPrayerTimes } from "@/lib/api/prayerTimes";
import { listRecordings } from "@/lib/cachedData";
import { clipFileUrl, loadClips } from "@/lib/clips";
import { addDays, hijriToIso, type PrayerTimes } from "@/lib/imamate";
import { SURAH_NAMES } from "@/lib/quran";
import { surahsMentioned } from "@/lib/surahIndex";
import { allNights, nightItems, nightRecordings } from "@/lib/ramadanNights";
import { NightView, type NightCell } from "@/components/NightView";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";
import { expandRamadan } from "@/lib/imamate";

interface Props {
  params: Promise<{ year: string; night: string } & LangParams>;
}

/** الصفحة بتتخزن ١٠ دقايق: حالة «بينزل دلوقتي» بتتحسب في المتصفح، فالكاش مش بيأثر عليها */
export const revalidate = 600;

export function generateStaticParams() {
  return [];
}

const load = cache(async (y: string, n: string) => {
  const year = Number(y);
  const night = Number(n);
  if (!Number.isInteger(year) || !Number.isInteger(night) || night < 1 || night > 30) return null;
  const [schedule, taraweeh] = await Promise.all([ramadanNights(), listRecordings({ category: "taraweeh" })]);
  const yearNights = allNights(schedule, taraweeh).filter((x) => x.year === year);
  if (!yearNights.some((x) => x.night === night)) return null;

  const ref = { year, night };
  const recs = nightRecordings(taraweeh, ref);
  const mine = schedule.filter((x) => x.year === year && x.night === night);
  // مواقيت الصلاة بس لو في جزء لسه تسجيله ما نزلش (عشان عدّاد «بعد ...»)
  let times: PrayerTimes = {};
  const day = hijriToIso(year, 9, night);
  if (day && mine.length > recs.length) {
    try {
      times = await makkahPrayerTimes([addDays(day, -1), day]);
    } catch {
      /* من غير مواقيت: بنستخدم مواعيد تقريبية */
    }
  }
  return { year, night, schedule, taraweeh, yearNights, items: nightItems(schedule, recs, ref, times), recs };
});

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const data = await load(params.year, params.night);
  if (!data) return {};
  const { t, toArabicDigits, surahTitle, comma } = pageL(params);
  const n = toArabicDigits(data.night);
  const y = toArabicDigits(data.year);
  // الناس بتدوّر «تراويح ياسر الدوسري ليلة ٢٧» و«تهجد ليلة ٢٧»: الكلمتين في العنوان
  const title = t("تراويح وتهجد ياسر الدوسري ليلة {n} رمضان {y} هـ | بدون إعلانات", { n, y });
  const surahs = [...new Set(data.recs.flatMap((r) => surahsMentioned(r)))].slice(0, 4).map((s) => surahTitle(s));
  const description = [
    t("تلاوات الشيخ ياسر الدوسري في ليلة {n} رمضان من المسجد الحرام", { n }),
    surahs.length ? surahs.join(comma) : "",
  ]
    .filter(Boolean)
    .join(t("، "));
  const meta = pageMeta(params, `/nights/${data.year}/${data.night}`, { description });
  return { ...meta, title: { absolute: title } };
}

export default async function NightPage(props: Props) {
  const params = await props.params;
  const data = await load(params.year, params.night);
  if (!data) notFound();
  const { year, night, schedule, taraweeh, yearNights, items, recs } = data;

  const i = yearNights.findIndex((x) => x.night === night);
  const prev = yearNights[i - 1]?.night ?? null;
  const next = yearNights[i + 1]?.night ?? null;

  const withRec = new Set(taraweeh.filter((r) => r.hijriYear === year).map((r) => r.night));
  const scheduled = new Set(schedule.filter((x) => x.year === year).map((x) => x.night));
  const grid: NightCell[] = Array.from({ length: 30 }, (_, k) => {
    const n = k + 1;
    return { night: n, state: withRec.has(n) ? "has" : scheduled.has(n) ? "sched" : "none" };
  });

  // ليالي الشيخ الجاية في نفس السنة (بمواعيد تقريبية)، والمتصفح بيختار أول واحدة لسه ما جتش
  const upcoming = expandRamadan(schedule.filter((x) => x.year === year && x.night > night))
    .map((s) => ({
      night: s.ramadanNight!,
      prayer: s.prayer as "taraweeh" | "tahajjud",
      startsAt: new Date(`${s.date}T${s.prayer === "taraweeh" ? "21:00" : "01:30"}:00+03:00`).toISOString(),
    }))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const surahs = [...new Set(recs.flatMap((r) => surahsMentioned(r)))].sort((a, b) => a - b).map((n) => ({ n, name: SURAH_NAMES[n - 1] }));

  const ids = new Set(recs.map((r) => r.id));
  const clips = (await loadClips().catch(() => []))
    .filter((c) => c.recordingId && ids.has(c.recordingId))
    .slice(0, 10)
    .map((c) => ({ id: c.id, title: c.title, poster: clipFileUrl(c.posterKey) }));

  return <NightView year={year} night={night} items={items} prev={prev} next={next} grid={grid} upcoming={upcoming} surahs={surahs} clips={clips} />;
}
