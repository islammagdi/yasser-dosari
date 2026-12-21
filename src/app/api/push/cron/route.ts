import { NextResponse } from "next/server";
import { sendDueImamateAlerts, sendDueRadioMornings, sendDueRamadanReminders, sendDueWirdReminders } from "@/lib/push/server";
import { sendDueRadioPush } from "@/lib/push/radio";
import { sendDueWeeklyTop } from "@/lib/push/weekly";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * المهمة الدورية من cron-job.org: بتبعت تذكيرات الورد اللي ميعادها جه،
 * وإشعار بداية صلاة الشيخ في الحرم، وإشعار الإذاعة التلقائي (٣ مرات في اليوم بتوقيت كل مشترك)، وإشعار أحسن مقطع كل جمعة. عشان الإشعار يوصل في وقته، خلّيها كل ٥ دقايق.
 * محمية بكلمة سر في الرابط (?key=) عشان محدش غيرك يقدر يشغّلها.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const key = new URL(req.url).searchParams.get("key");
  if (!secret || key !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    // كل واحدة لوحدها: لو واحدة وقعت التانية تكمّل
    const [wird, imamate, ramadan, radio, radioMorning, weekly] = await Promise.allSettled([
      sendDueWirdReminders(),
      sendDueImamateAlerts(),
      sendDueRamadanReminders(),
      sendDueRadioPush(),
      sendDueRadioMornings(),
      sendDueWeeklyTop(),
    ]);
    const out = (r: PromiseSettledResult<unknown>) => (r.status === "fulfilled" ? r.value : { error: String(r.reason) });
    return NextResponse.json({ wird: out(wird), imamate: out(imamate), ramadan: out(ramadan), radio: out(radio), radioMorning: out(radioMorning), weekly: out(weekly) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 500 });
  }
}
