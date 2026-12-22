import { getFresh, listKeys, putJson } from "@/lib/admin/r2";
import { TZ_PREFIX, hashOfSubKey, listSubKeys, parseTzKey, sendToKeys, type PushMessage } from "./server";

/**
 * إشعار الإذاعة التلقائي: ٣ مرات كل يوم، الساعة ٩ الصبح و٤ العصر و٨ بالليل،
 * **بتوقيت موبايل المشترك نفسه** (مش مكة)، ومن غير ما نبص على أي إشعار اتبعت قبله.
 * كل جهاز بيبعت منطقته الزمنية وهو بيشترك (أو أول ما يفتح الموقع بعد التحديث ده)؛
 * اللي لسه منطقته مش معروفة بيوصله على توقيت مكة لحد ما يفتح الموقع.
 * الرابط فيه ?src=radio، فلوحة الإحصائيات بتعرض الزيارات اللي جاية منه لوحدها.
 * التشغيل والإيقاف من لوحة الإشعارات في /admin.
 */

const SETTINGS_KEY = "push/radio-auto.json";
const SENT_PREFIX = "push/radio-sent/";

export interface RadioAutoSettings {
  /** إشعار الإذاعة ٣ مرات في اليوم */
  enabled: boolean;
  /** إشعار «أكتر مقطع اتشاف الأسبوع ده» كل جمعة (lib/push/weekly) */
  weekly: boolean;
}

export async function loadRadioAuto(): Promise<RadioAutoSettings> {
  const s = await getFresh<Partial<RadioAutoSettings>>(SETTINGS_KEY).catch(() => null);
  // الأسبوعي شغال من الأول، إلا لو اتقفل من اللوحة
  return { enabled: Boolean(s?.enabled), weekly: s?.weekly !== false };
}

export async function saveRadioAuto(s: RadioAutoSettings) {
  await putJson(SETTINGS_KEY, s);
}

type SlotName = "morning" | "afternoon" | "night" | "friday";

/** المواعيد بتوقيت المشترك */
export const RADIO_SLOTS: { name: Exclude<SlotName, "friday">; at: string; label: string }[] = [
  { name: "morning", at: "09:00", label: "الصبح" },
  { name: "afternoon", at: "16:00", label: "العصر" },
  { name: "night", at: "20:00", label: "بالليل" },
];

/** اللي منطقته مش معروفة لسه */
const DEFAULT_TZ = "Asia/Riyadh";
/** لو المهمة اتأخرت أكتر من كده عن الميعاد، الإشعار ده بيتلغي (مش هنبعت «صباح الخير» الضهر) */
const LATE_MIN = 50;
/** لو الموبايل مقفول، الإشعار يفضل مستني ٣ ساعات بس */
const TTL = 3 * 60 * 60;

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

/** الساعة والتاريخ واليوم دلوقتي في منطقة زمنية معيّنة */
function localNow(tz: string, now: Date): { date: string; minutes: number; friday: boolean } | null {
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })
        .formatToParts(now)
        .map((x) => [x.type, x.value]),
    );
    return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), friday: p.weekday === "Fri" };
  } catch {
    return null;
  }
}

/** الرسالة بتتغيّر كل يوم، والجمعة الصبح ليها رسالة خاصة */
export function radioMessage(slot: Exclude<SlotName, "friday">, date: string, friday: boolean): Msg {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  if (friday && slot === "morning") {
    const list = MESSAGES.friday;
    return list[Math.floor(day / 7) % list.length];
  }
  const list = MESSAGES[slot];
  return list[day % list.length];
}

/**
 * بيتنادي من مهمة الـ cron كل ٥ دقايق. كل مرة: قراءة الإعداد وقايمة أسماء واحدة،
 * والاشتراكات نفسها مبتتقريش غير لما ميعاد منطقة يجي.
 */
type RadioGroup = { tz: string; slot: string; sent: number; removed: number; failed: number };

export async function sendDueRadioPush(now = new Date()): Promise<{ skipped?: string; groups?: RadioGroup[] }> {
  const settings = await loadRadioAuto();
  if (!settings.enabled) return { skipped: "off" };

  // المشتركين حسب المنطقة الزمنية
  const byTz = new Map<string, Set<string>>();
  for (const key of await listKeys(TZ_PREFIX)) {
    const x = parseTzKey(key);
    if (!x) continue;
    if (!byTz.has(x.tz)) byTz.set(x.tz, new Set());
    byTz.get(x.tz)!.add(x.hash);
  }

  // المناطق اللي ميعادها جه دلوقتي
  const due: { tz: string; slot: Exclude<SlotName, "friday">; date: string; friday: boolean }[] = [];
  for (const tz of new Set([...byTz.keys(), DEFAULT_TZ])) {
    const local = localNow(tz, now);
    if (!local) continue;
    const slot = RADIO_SLOTS.find((s) => {
      const d = local.minutes - toMin(s.at);
      return d >= 0 && d <= LATE_MIN;
    });
    if (slot) due.push({ tz, slot: slot.name, date: local.date, friday: local.friday });
  }
  if (!due.length) return { skipped: "not-time" };

  const subKeys = await listSubKeys();
  const known = new Set([...byTz.values()].flatMap((s) => [...s]));
  const groups: RadioGroup[] = [];

  for (const d of due) {
    const marker = `${SENT_PREFIX}${d.date}/${d.slot}/${encodeURIComponent(d.tz)}.json`;
    if (await getFresh(marker)) continue;
    const hashes = byTz.get(d.tz) ?? new Set<string>();
    // منطقة مكة: كمان كل اللي منطقته لسه مش معروفة
    const keys = subKeys.filter((k) => {
      const h = hashOfSubKey(k);
      return hashes.has(h) || (d.tz === DEFAULT_TZ && !known.has(h));
    });
    // العلامة قبل الإرسال: لو مهمتين اشتغلوا مع بعض، التانية مش هتبعت تاني
    await putJson(marker, { at: now.toISOString(), count: keys.length });
    if (!keys.length) continue;
    const msg = radioMessage(d.slot, d.date, d.friday);
    const r = await sendToKeys(keys, { ...msg, url: "/radio?src=radio", en: { ...msg.en, url: "/en/radio?src=radio" } } satisfies PushMessage, TTL);
    groups.push({ tz: d.tz, slot: d.slot, ...r });
  }
  return groups.length ? { groups } : { skipped: "already-sent" };
}
