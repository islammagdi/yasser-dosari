import { getFresh, putJson } from "@/lib/admin/r2";
import { recordings } from "@/lib/api";
import { makkahTime, makkahToday } from "@/lib/imamate";
import { broadcast, pushHistory, type PushMessage } from "./server";

/**
 * إشعار الإذاعة التلقائي: بيدعو الناس يسمعوا الإذاعة في أوقات ثابتة (بتوقيت مكة).
 * عشان محدش يقفل الإشعارات:
 * - إشعار واحد بالكتير في اليوم، والميعاد بيلف بين الصبح وبعد العصر وبالليل.
 * - مبيتبعتش لو فيه أي إشعار تاني اتبعت في آخر ٢٠ ساعة (تلاوة جديدة، إمامة، ...).
 * - مبيتبعتش في يوم فيه إمامة للشيخ (إشعار البث كفاية).
 * التشغيل والإيقاف وعدد المرات من لوحة الإشعارات في /admin.
 */

const SETTINGS_KEY = "push/radio-auto.json";
const SENT_PREFIX = "push/radio-sent/";

export type RadioEvery = 1 | 2 | 3;
export interface RadioAutoSettings {
  enabled: boolean;
  /** كل كام يوم يتبعت: ١ = كل يوم، ٢ = يوم ويوم، ٣ = كل ٣ أيام */
  every: RadioEvery;
}

const DEFAULTS: RadioAutoSettings = { enabled: false, every: 2 };

export async function loadRadioAuto(): Promise<RadioAutoSettings> {
  const s = await getFresh<Partial<RadioAutoSettings>>(SETTINGS_KEY).catch(() => null);
  const every = s?.every === 1 || s?.every === 2 || s?.every === 3 ? s.every : DEFAULTS.every;
  return { enabled: Boolean(s?.enabled), every };
}

export async function saveRadioAuto(s: RadioAutoSettings) {
  await putJson(SETTINGS_KEY, s);
}

type SlotName = "morning" | "afternoon" | "night" | "friday";

/** مواعيد الإرسال بتوقيت مكة (ساعة مصر في الشتا أقل بساعة) */
export const RADIO_SLOTS: Record<SlotName, { at: string; label: string }> = {
  morning: { at: "08:00", label: "الصبح" },
  afternoon: { at: "16:45", label: "بعد العصر" },
  night: { at: "21:30", label: "بالليل" },
  friday: { at: "10:00", label: "الجمعة الصبح" },
};

/** لو المهمة اتأخرت أكتر من كده عن الميعاد، بنستنى المرة الجاية */
const LATE_MIN = 60;
/** أي إشعار اتبعت في آخر المدة دي بيلغي إشعار الإذاعة النهارده */
const QUIET_HOURS = 20;

type Msg = Omit<PushMessage, "url" | "image"> & { en: { title: string; body: string } };

const MESSAGES: Record<SlotName, Msg[]> = {
  morning: [
    {
      title: "☀️ ابدأ يومك بالقرآن",
      body: "افتح إذاعة الشيخ ياسر الدوسري وخلّي صباحك بتلاوة.",
      en: { title: "☀️ Start your day with the Quran", body: "Open Sheikh Yasser Al-Dosari's radio and begin your morning with a recitation." },
    },
    {
      title: "📻 صباحك قرآن",
      body: "تلاوات الشيخ ياسر الدوسري شغّالة على الإذاعة، واحدة ورا التانية.",
      en: { title: "📻 A morning with the Quran", body: "Sheikh Yasser Al-Dosari's recitations are playing on the radio, one after another." },
    },
  ],
  afternoon: [
    {
      title: "🚗 في الطريق؟",
      body: "شغّل إذاعة الشيخ ياسر الدوسري وخلّي مشوارك كله قرآن.",
      en: { title: "🚗 On the road?", body: "Turn on Sheikh Yasser Al-Dosari's radio and fill your trip with the Quran." },
    },
    {
      title: "📻 الإذاعة شغّالة الآن",
      body: "تلاوات مختارة بصوت الشيخ ياسر الدوسري تشتغل ورا بعض. خلّيها معاك وانت شغّال.",
      en: { title: "📻 The radio is on now", body: "Selected recitations by Sheikh Yasser Al-Dosari, playing back to back. Keep it on while you work." },
    },
    {
      title: "مش عارف تسمع إيه؟",
      body: "سيبها على الإذاعة. تلاوات الشيخ هتشتغل لوحدها واحدة ورا التانية.",
      en: { title: "Not sure what to listen to?", body: "Leave it to the radio. The Sheikh's recitations will play one after another." },
    },
  ],
  night: [
    {
      title: "🌙 قبل ما تنام",
      body: "تلاوات هادية بصوت الشيخ ياسر الدوسري على الإذاعة. اسمع وارتاح.",
      en: { title: "🌙 Before you sleep", body: "Calm recitations by Sheikh Yasser Al-Dosari on the radio. Listen and unwind." },
    },
    {
      title: "📻 تلاوات من الأرشيف",
      body: "كل مرة تفتح الإذاعة هتلاقي تلاوة مختلفة من أرشيف الشيخ. جرّب دلوقتي.",
      en: { title: "📻 From the archive", body: "Every time you open the radio you'll find a different recitation from the Sheikh's archive." },
    },
  ],
  friday: [
    {
      title: "🕌 جمعة مباركة",
      body: "اقضي يومك مع تلاوات الشيخ ياسر الدوسري على الإذاعة.",
      en: { title: "🕌 Jumuah Mubarak", body: "Spend your day with Sheikh Yasser Al-Dosari's recitations on the radio." },
    },
  ],
};

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** النهارده: يوم إرسال ولا لأ، وأنهي ميعاد، وأنهي رسالة */
export function radioPlanFor(today: string, every: RadioEvery): { slot: SlotName; msg: Msg } | null {
  const day = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  const friday = new Date(`${today}T12:00:00Z`).getUTCDay() === 5;
  if (friday) {
    const list = MESSAGES.friday;
    return { slot: "friday", msg: list[Math.floor(day / 7) % list.length] };
  }
  if (day % every !== 0) return null;
  const turn = Math.floor(day / every);
  const order: SlotName[] = ["morning", "afternoon", "night"];
  const slot = order[turn % order.length];
  const list = MESSAGES[slot];
  return { slot, msg: list[Math.floor(turn / order.length) % list.length] };
}

/**
 * بيتنادي من مهمة الـ cron كل ٥ دقايق. أغلب المرات بيرجع على طول من غير ما يقرا أي حاجة من R2،
 * لأن أول فحص هو الوقت بس.
 */
export async function sendDueRadioPush(now = new Date()): Promise<{ skipped?: string; sent?: number; removed?: number; failed?: number }> {
  const today = makkahToday(now);
  const nowMin = toMin(makkahTime(now));
  // أول فحص من غير أي طلب: الإعدادات ممكن تخلّي اليوم مش يوم إرسال، بس الميعاد نفسه لازم يكون جه
  const possible = (["morning", "afternoon", "night", "friday"] as SlotName[]).some((s) => {
    const d = nowMin - toMin(RADIO_SLOTS[s].at);
    return d >= 0 && d <= LATE_MIN;
  });
  if (!possible) return { skipped: "not-time" };

  const settings = await loadRadioAuto();
  if (!settings.enabled) return { skipped: "off" };
  const plan = radioPlanFor(today, settings.every);
  if (!plan) return { skipped: "not-today" };
  const late = nowMin - toMin(RADIO_SLOTS[plan.slot].at);
  if (late < 0 || late > LATE_MIN) return { skipped: "not-time" };

  const marker = `${SENT_PREFIX}${today}.json`;
  if (await getFresh(marker)) return { skipped: "already-sent" };

  // فيه إشعار تاني اتبعت قريب؟ نسيب الناس ترتاح
  const last = (await pushHistory())[0];
  if (last && now.getTime() - Date.parse(last.at) < QUIET_HOURS * 3600_000) {
    await putJson(marker, { skipped: "recent-push", at: now.toISOString() });
    return { skipped: "recent-push" };
  }

  // يوم فيه إمامة للشيخ: إشعار البث المباشر كفاية
  const slots = await recordings.imamate().catch(() => []);
  if (slots.some((s) => !s.backup && s.date === today)) {
    await putJson(marker, { skipped: "imamate-day", at: now.toISOString() });
    return { skipped: "imamate-day" };
  }

  // العلامة قبل الإرسال: لو مهمتين اشتغلوا مع بعض، التانية مش هتبعت تاني
  await putJson(marker, { slot: plan.slot, at: now.toISOString() });
  const r = await broadcast("recitations", { ...plan.msg, url: "/radio", en: { ...plan.msg.en, url: "/en/radio" } });
  return { ...r };
}
