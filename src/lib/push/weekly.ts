import { getFresh, putJson } from "@/lib/admin/r2";
import { clipFileUrl } from "@/lib/clips";
import { makkahTime, makkahToday } from "@/lib/imamate";
import { topClipWeek } from "@/lib/stats/topWeek";
import { loadRadioAuto } from "./radio";
import { broadcast } from "./server";

/**
 * إشعار «أكتر مقطع اتشاف الأسبوع ده»: مرة كل جمعة الساعة ٥ العصر بتوقيت مكة (بعد العصر).
 * سبب ثابت يرجّع الناس للموقع كل أسبوع من غير شغل يدوي. بيتقفل من لوحة الإشعارات.
 * الرابط فيه ?src=weekly عشان الإحصائيات تعدّ الزيارات اللي جاية منه.
 */
const AT = 17 * 60;
const LATE_MIN = 60;
const SENT_PREFIX = "push/weekly-sent/";

export async function sendDueWeeklyTop(now = new Date()): Promise<{ skipped?: string; sent?: number; removed?: number; failed?: number }> {
  const today = makkahToday(now);
  if (new Date(`${today}T12:00:00Z`).getUTCDay() !== 5) return { skipped: "not-friday" };
  const [h, m] = makkahTime(now).split(":").map(Number);
  const late = h * 60 + m - AT;
  if (late < 0 || late > LATE_MIN) return { skipped: "not-time" };

  const settings = await loadRadioAuto();
  if (!settings.weekly) return { skipped: "off" };
  const marker = `${SENT_PREFIX}${today}.json`;
  if (await getFresh(marker)) return { skipped: "already-sent" };

  const top = await topClipWeek();
  // العلامة قبل الإرسال: لو مهمتين اشتغلوا مع بعض، التانية مش هتبعت تاني
  await putJson(marker, { at: now.toISOString(), clip: top?.clip.id ?? null });
  if (!top) return { skipped: "no-data" };

  const url = `/clips?c=${encodeURIComponent(top.clip.id)}&src=weekly`;
  return broadcast("recitations", {
    title: "🎬 أكتر مقطع اتشاف الأسبوع ده",
    body: `${top.clip.title} — شوفه واسمعه دلوقتي`,
    url,
    image: clipFileUrl(top.clip.posterKey),
    en: { title: "🎬 This week's most-watched clip", body: `${top.clip.title} — watch it now`, url: `/en${url}` },
  });
}
