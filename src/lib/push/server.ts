import { createHash } from "node:crypto";
import * as webpush from "./webpush";
import { deleteKey, getFresh, listKeys, putJson } from "@/lib/admin/r2";
import { recordings } from "@/lib/api";
import { makkahTime, makkahToday, prayerTitle } from "@/lib/imamate";
import { MAKKAH_LIVE_URL } from "@/lib/site";
import { memo } from "@/lib/memo";

/**
 * إشعارات الويب (Web Push): الاشتراكات محفوظة على R2، كل جهاز في ملف لوحده.
 * اسم الملف بصمة من عنوان الاشتراك، فمحدش يقدر يخمّنه.
 */
const PREFIX = "push/subs/";

export interface StoredSub {
  subscription: webpush.PushSubscription;
  /** الأنواع اللي الجهاز مشترك فيها */
  /**
   * الأنواع: chosen = الزائر اختارها بنفسه من الإعدادات. من غيرها بيوصله كل حاجة
   * (المشتركين القدام اتسجلوا والإشعارات عامة، فمنقطعش عنهم حاجة كانت بتوصلهم).
   */
  topics: { recitations?: boolean; imamate?: boolean; ramadan?: boolean; chosen?: boolean };
  /** لغة الموقع وقت الاشتراك (الاشتراكات القديمة من غيرها = عربي) */
  lang?: PushLang;
  /** المنطقة الزمنية بتاعة الجهاز (زي Africa/Cairo)، عشان إشعار الإذاعة يوصل على ساعته هو */
  tz?: string;
  createdAt: string;
}

export type PushLang = "ar" | "en";

export interface PushMessage {
  title: string;
  body: string;
  url?: string;
  /** صورة كبيرة بتظهر لما الإشعار يتفتح (أندرويد وويندوز). من غيرها: صورة الموقع */
  image?: string;
  /**
   * النسخة الإنجليزي للمشتركين من الموقع الإنجليزي. من غيرها بيوصلهم العربي.
   * url: لو مش مكتوب، بيبقى نفس الرابط تحت /en
   */
  en?: { title: string; body: string; url?: string };
  /**
   * صيغة بتكلّم المشترك باسمه، فيها {name}. الاسم مبيوصلش السيرفر: الـ service worker بيحطه من على الجهاز.
   * من غيرها: الكلام بيبدأ بـ «يا <الاسم>، …». personal: false يبعت الإشعار زي ما هو من غير اسم.
   */
  titleNamed?: string;
  bodyNamed?: string;
  personal?: boolean;
}

/** «/fard/x» ← «/en/fard/x»، والروابط الخارجية زي ما هي */
export const enUrl = (url = "/") => (url.startsWith("/") && !url.startsWith("/en") ? `/en${url === "/" ? "" : url}` : url);

/** صورة الإشعار الافتراضية: صورة الشيخ واسمه (نفس صورة مشاركة الموقع) */
const DEFAULT_IMAGE = "/og.jpg";

/** المشتركين الإنجليزي ملفاتهم بتخلص بـ .en.json: كده نعدّهم ونبعتلهم من غير ما نفتح كل ملف */
const hashOf = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 40);
const keyFor = (endpoint: string, lang: PushLang = "ar") => `${PREFIX}${hashOf(endpoint)}${lang === "en" ? ".en" : ""}.json`;
const isEnKey = (key: string) => key.endsWith(".en.json");

/** خدمات الإشعارات المعروفة بس (جوجل، موزيلا، أبل، مايكروسوفت) */
export function validSubscription(s: unknown): s is webpush.PushSubscription {
  const sub = s as webpush.PushSubscription;
  try {
    const host = new URL(sub.endpoint).hostname;
    const known = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(host);
    return known && typeof sub.keys?.p256dh === "string" && typeof sub.keys?.auth === "string";
  } catch {
    return false;
  }
}

// ---------- المنطقة الزمنية لكل مشترك ----------
// ملف فاضي لكل جهاز، والمنطقة الزمنية في اسمه: push/tz/<بصمة>@Africa%2FCairo.json
// كده مهمة الإذاعة بتعرف مين في أنهي منطقة من قايمة أسماء واحدة، من غير ما تفتح ملف كل مشترك.
export const TZ_PREFIX = "push/tz/";

/** منطقة زمنية حقيقية؟ (اللي المتصفح بيبعتها زي Africa/Cairo) */
export function validTz(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length > 64 || !/^[A-Za-z_+\-/0-9]+$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** من اسم الملف: بصمة الجهاز ومنطقته */
export function parseTzKey(key: string): { hash: string; tz: string } | null {
  const m = key.slice(TZ_PREFIX.length).match(/^([0-9a-f]+)@(.+)\.json$/);
  if (!m) return null;
  try {
    return { hash: m[1], tz: decodeURIComponent(m[2]) };
  } catch {
    return null;
  }
}

async function clearTzKeys(hash: string, keep?: string) {
  const keys = (await listKeys(`${TZ_PREFIX}${hash}@`).catch(() => [] as string[])).filter((k) => k !== keep);
  await Promise.all(keys.map((k) => deleteKey(k)));
}

export async function saveSubscription(sub: webpush.PushSubscription, topics: StoredSub["topics"], lang: PushLang = "ar", tz?: string) {
  const zone = validTz(tz) ? tz : undefined;
  await putJson(keyFor(sub.endpoint, lang), { subscription: sub, topics, lang, tz: zone, createdAt: new Date().toISOString() } satisfies StoredSub);
  // لو الجهاز كان مشترك باللغة التانية، نشيل الملف القديم عشان الإشعار ميوصلش مرتين
  await deleteKey(keyFor(sub.endpoint, lang === "en" ? "ar" : "en"));
  if (zone) {
    const hash = hashOf(sub.endpoint);
    const key = `${TZ_PREFIX}${hash}@${encodeURIComponent(zone)}.json`;
    await putJson(key, {});
    await clearTzKeys(hash, key);
  }
}

export async function deleteSubscription(endpoint: string) {
  await Promise.all([deleteKey(keyFor(endpoint, "ar")), deleteKey(keyFor(endpoint, "en")), clearTzKeys(hashOf(endpoint))]);
}

/** بصمة الجهاز من اسم ملف الاشتراك (push/subs/<بصمة>[.en].json) */
export const hashOfSubKey = (key: string) => key.slice(PREFIX.length).replace(/(\.en)?\.json$/, "");
export const listSubKeys = () => listKeys(PREFIX);

/** بيضيف ?src=... للروابط الداخلية، عشان الإحصائيات تعرف إن الزيارة جاية من الإشعار */
export function withSrc(url: string | undefined, src: string): string | undefined {
  if (!url || !url.startsWith("/") || /[?&]src=/.test(url)) return url;
  const [path, hash = ""] = url.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}src=${src}${hash ? `#${hash}` : ""}`;
}

export async function countSubscriptions(): Promise<number> {
  return (await listKeys(PREFIX)).length;
}

/** عدد المشتركين بكل لغة */
export async function countSubscriptionsByLang(): Promise<Record<PushLang, number>> {
  const keys = await listKeys(PREFIX);
  const en = keys.filter(isEnKey).length;
  return { ar: keys.length - en, en };
}

// ---------- سجل الإشعارات ----------
// آخر ٣٠ إشعار اتبعت (من اللوحة أو أوتوماتيك)، عشان صفحة الإشعارات تعرضهم.
const HISTORY_KEY = "push/history.json";
export interface PushLog {
  title: string;
  body: string;
  url?: string;
  sent: number;
  at: string;
}

export async function pushHistory(): Promise<PushLog[]> {
  return (await getFresh<PushLog[]>(HISTORY_KEY).catch(() => null)) ?? [];
}

async function logPush(entry: PushLog) {
  try {
    const list = await pushHistory();
    await putJson(HISTORY_KEY, [entry, ...list].slice(0, 30));
  } catch {
    /* السجل مش مهم لدرجة إنه يوقف الإرسال */
  }
}

let configured = false;
function configure() {
  if (configured) return;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) throw new Error("مفاتيح الإشعارات (VAPID) مش متظبطة على السيرفر");
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", pub, priv);
  configured = true;
}

/** بيبعت لكل المشتركين في النوع ده، وبيمسح الاشتراكات اللي انتهت (الزائر لغى أو مسح المتصفح) */
export type PushTopic = "recitations" | "imamate" | "ramadan";

export async function broadcast(topic: PushTopic, msg: PushMessage): Promise<{ sent: number; removed: number; failed: number }> {
  // الإشعارات العامة كلها بتتعلّم ?src=push، إلا لو الرابط فيه مصدر تاني
  const tagged: PushMessage = { ...msg, url: withSrc(msg.url, "push"), en: msg.en && { ...msg.en, url: withSrc(msg.en.url, "push") } };
  const r = await sendToKeys(await listKeys(PREFIX), tagged, undefined, topic);
  await logPush({ title: msg.title, body: msg.body, url: msg.url, sent: r.sent, at: new Date().toISOString() });
  return r;
}

/**
 * بيبعت لاشتراكات معيّنة (أسماء ملفاتها)، وبيمسح اللي انتهت. من غير سجل.
 * ttl: لو الموبايل مقفول، الإشعار يفضل مستني قد إيه (بالثواني) قبل ما يتلغي
 * topic: اللي اختار الأنواع من الإعدادات وقافل النوع ده مبيوصلوش
 */
export async function sendToKeys(keys: string[], msg: PushMessage, ttl = 60 * 60 * 24, topic: PushTopic = "recitations"): Promise<{ sent: number; removed: number; failed: number }> {
  configure();
  const { en, ...ar } = msg;
  const payload = JSON.stringify({ ...ar, image: msg.image || DEFAULT_IMAGE, lang: "ar" });
  // المشترك الإنجليزي: النسخة الإنجليزي لو موجودة، وإلا العربي
  const payloadEn = en ? JSON.stringify({ ...ar, title: en.title, body: en.body, url: en.url ?? enUrl(msg.url), image: msg.image || DEFAULT_IMAGE, lang: "en" }) : payload;
  let sent = 0;
  let removed = 0;
  let failed = 0;
  // دفعات من ٥٠ عشان منضغطش على السيرفر
  for (let i = 0; i < keys.length; i += 50) {
    await Promise.all(
      keys.slice(i, i + 50).map(async (key) => {
        const s = await getFresh<StoredSub>(key);
        if (!s?.subscription) return;
        // اللي اختار الأنواع من الإعدادات: بيوصله اللي سايبه مفتوح بس. غير كده: كل حاجة
        if (s.topics?.chosen && s.topics[topic] === false) return;
        try {
          // high: بيوصل على طول حتى لو الموبايل في وضع توفير البطارية (Doze)، بدل ما يستنى لحد ما يصحى
          await webpush.sendNotification(s.subscription, isEnKey(key) ? payloadEn : payload, { TTL: ttl, urgency: "high" });
          sent++;
        } catch (err) {
          const code = (err as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) {
            await Promise.all([deleteKey(key), clearTzKeys(hashOfSubKey(key))]);
            removed++;
          } else failed++;
        }
      }),
    );
  }
  return { sent, removed, failed };
}

// ---------- تذكير الورد اليومي ----------
// كل جهاز فعّل التذكير ليه ملف فيه الاشتراك والساعة والمنطقة الزمنية وآخر يوم اتبعتله فيه.
// الملفات متقسّمة على ٢٤ فولدر حسب ساعة الميعاد بتوقيت UTC: push/wird-h/18/<بصمة>.json
// فالمهمة اللي بتشتغل كل ٥ دقايق بتقرا الفولدرات القريبة من الساعة دي بس، مش كل المشتركين.

/** الشكل القديم (فولدر واحد لكل الأجهزة). المهمة بتنقل أي ملف فيه للشكل الجديد لوحدها */
const LEGACY_WIRD_PREFIX = "push/wird/";
const WIRD_PREFIX = "push/wird-h/";

interface WirdReminder {
  subscription: webpush.PushSubscription;
  /** "20:00" بتوقيت الزائر */
  time: string;
  /** المنطقة الزمنية بتاعة جهاز الزائر، زي Africa/Cairo */
  tz: string;
  /** آخر يوم (بتوقيت الزائر) اتبعتله فيه التذكير */
  lastSent?: string;
  /** لغة الموقع اللي فعّل منها التذكير (القديم من غيرها = عربي) */
  lang?: PushLang;
}

const DAY_MIN = 24 * 60;
const pad2 = (n: number) => n.toString().padStart(2, "0");
const wirdHash = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 40);
const legacyWirdKey = (endpoint: string) => `${LEGACY_WIRD_PREFIX}${wirdHash(endpoint)}.json`;
const wirdKey = (endpoint: string, hour: number) => `${WIRD_PREFIX}${pad2(hour)}/${wirdHash(endpoint)}.json`;
const ALL_HOURS = Array.from({ length: 24 }, (_, h) => h);

/** الساعة (بتوقيت UTC) اللي التذكير بيجي فيها النهارده */
function wirdUtcHour(r: Pick<WirdReminder, "time" | "tz">, now: Date): number {
  const [h, m] = r.time.split(":").map(Number);
  const due = h * 60 + m;
  const local = localNow(r.tz, now);
  if (!local) return Math.floor(due / 60);
  const offset = local.minutes - (now.getUTCHours() * 60 + now.getUTCMinutes());
  const dueUtc = (((due - offset) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return Math.floor(dueUtc / 60);
}

/** بيمسح ملفات الجهاز ده من كل الفولدرات (ماعدا اللي هنكتب فيه) ومن الشكل القديم */
async function clearWirdKeys(endpoint: string, keep?: string) {
  const keys = [legacyWirdKey(endpoint), ...ALL_HOURS.map((h) => wirdKey(endpoint, h))].filter((k) => k !== keep);
  await Promise.all(keys.map((k) => deleteKey(k)));
}

export async function saveWirdReminder(sub: webpush.PushSubscription, time: string, tz: string, lang: PushLang = "ar") {
  const key = wirdKey(sub.endpoint, wirdUtcHour({ time, tz }, new Date()));
  // لو الساعة اتغيرت في نفس الفولدر، بنحافظ على آخر يوم اتبعت فيه عشان التذكير ميتكررش النهارده
  const prev = await getFresh<WirdReminder>(key);
  await putJson(key, { subscription: sub, time, tz, lang, lastSent: prev?.lastSent } satisfies WirdReminder);
  await clearWirdKeys(sub.endpoint, key);
}

export async function deleteWirdReminder(endpoint: string) {
  await clearWirdKeys(endpoint);
}

export async function countWirdReminders(): Promise<number> {
  const [now, legacy] = await Promise.all([listKeys(WIRD_PREFIX), listKeys(LEGACY_WIRD_PREFIX)]);
  return now.length + legacy.length;
}

/** بينقل ملفات الشكل القديم لفولدر الساعة بتاعها. بعد أول مرة مفيش حاجة تتنقل، وبيبقى طلب LIST واحد بس */
async function migrateLegacyWird(now: Date): Promise<number> {
  const keys = await listKeys(LEGACY_WIRD_PREFIX);
  for (let i = 0; i < keys.length; i += 50) {
    await Promise.all(
      keys.slice(i, i + 50).map(async (key) => {
        const r = await getFresh<WirdReminder>(key);
        if (r?.subscription?.endpoint && r.time) await putJson(wirdKey(r.subscription.endpoint, wirdUtcHour(r, now)), r);
        await deleteKey(key);
      }),
    );
  }
  return keys.length;
}

/** الساعة والتاريخ دلوقتي في منطقة زمنية معيّنة */
function localNow(tz: string, now: Date) {
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(now)
        .map((x) => [x.type, x.value]),
    );
    return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
  } catch {
    return null;
  }
}

/**
 * بيتنادي كل ٥ دقايق: بيبعت التذكير لكل جهاز وصل ميعاده النهارده ولسه متبعتلوش.
 * لو المهمة اتأخرت أكتر من ساعة عن الميعاد، بنستنى بكرة بدل ما نبعت في وقت غريب.
 * بنقرا ٤ فولدرات بس (من ساعتين قبل لحد ساعة بعد): ساعة الإرسال، وساعة احتياطي لو التوقيت الصيفي غيّر الساعة.
 */
export async function sendDueWirdReminders(now = new Date()): Promise<{ checked: number; sent: number; removed: number; migrated: number }> {
  configure();
  const migrated = await migrateLegacyWird(now);
  const utcMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  const hours = [...new Set([-120, -60, 0, 60].map((d) => Math.floor((((utcMin + d) % DAY_MIN) + DAY_MIN) % DAY_MIN / 60)))];
  const keys = (await Promise.all(hours.map((h) => listKeys(`${WIRD_PREFIX}${pad2(h)}/`)))).flat();
  let sent = 0;
  let removed = 0;
  const payloads: Record<PushLang, string> = {
    ar: JSON.stringify({ title: "وردك اليوم 📖", body: "حان وقت وردك. استمع لورد اليوم بصوت الشيخ ياسر الدوسري.", titleNamed: "{name}، وردك مستنيك 📖", bodyNamed: "يلا يا {name}، ورد النهارده جاهز بصوت الشيخ ياسر الدوسري.", url: "/", lang: "ar" } satisfies PushMessage & { lang: PushLang }),
    en: JSON.stringify({ title: "Your daily wird 📖", body: "It’s time for your wird. Listen to today’s portion recited by Sheikh Yasser Al-Dosari.", titleNamed: "{name}, your wird is waiting 📖", url: "/en", lang: "en" } satisfies PushMessage & { lang: PushLang }),
  };
  for (let i = 0; i < keys.length; i += 50) {
    await Promise.all(
      keys.slice(i, i + 50).map(async (key) => {
        const r = await getFresh<WirdReminder>(key);
        if (!r) return;
        const local = localNow(r.tz, now);
        const [h, m] = r.time.split(":").map(Number);
        const due = h * 60 + m;
        if (!local || r.lastSent === local.date || local.minutes < due || local.minutes - due > 60) return;
        try {
          await webpush.sendNotification(r.subscription, payloads[r.lang === "en" ? "en" : "ar"], { TTL: 60 * 60 * 3, urgency: "high" });
          // لو التوقيت الصيفي غيّر ساعة الميعاد بتوقيت UTC، بننقل الملف لفولدره الصح
          const target = wirdKey(r.subscription.endpoint, wirdUtcHour(r, now));
          await putJson(target, { ...r, lastSent: local.date });
          if (target !== key) await deleteKey(key);
          sent++;
        } catch (err) {
          const code = (err as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) {
            await deleteKey(key);
            removed++;
          }
        }
      }),
    );
  }
  return { checked: keys.length, sent, removed, migrated };
}

// ---------- «صباحك بالإذاعة» ----------
// نفس فكرة تذكير الورد بالظبط (فولدر لكل ساعة بتوقيت UTC)، بس الإشعار بيفتح الإذاعة وتشتغل على طول.
const RADIO_PREFIX = "push/radio-h/";
const radioKey = (endpoint: string, hour: number) => `${RADIO_PREFIX}${pad2(hour)}/${wirdHash(endpoint)}.json`;

async function clearRadioKeys(endpoint: string, keep?: string) {
  await Promise.all(ALL_HOURS.map((h) => radioKey(endpoint, h)).filter((k) => k !== keep).map((k) => deleteKey(k)));
}

export async function saveRadioMorning(sub: webpush.PushSubscription, time: string, tz: string, lang: PushLang = "ar") {
  const key = radioKey(sub.endpoint, wirdUtcHour({ time, tz }, new Date()));
  const prev = await getFresh<WirdReminder>(key);
  await putJson(key, { subscription: sub, time, tz, lang, lastSent: prev?.lastSent } satisfies WirdReminder);
  await clearRadioKeys(sub.endpoint, key);
}

export async function deleteRadioMorning(endpoint: string) {
  await clearRadioKeys(endpoint);
}

export async function countRadioMornings(): Promise<number> {
  return (await listKeys(RADIO_PREFIX)).length;
}

export async function sendDueRadioMornings(now = new Date()): Promise<{ checked: number; sent: number; removed: number }> {
  configure();
  const utcMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  const hours = [...new Set([-120, -60, 0, 60].map((d) => Math.floor((((utcMin + d) % DAY_MIN) + DAY_MIN) % DAY_MIN / 60)))];
  const keys = (await Promise.all(hours.map((h) => listKeys(`${RADIO_PREFIX}${pad2(h)}/`)))).flat();
  let sent = 0;
  let removed = 0;
  const payloads: Record<PushLang, string> = {
    ar: JSON.stringify({ title: "صباحك بالإذاعة 📻", body: "إذاعة الشيخ ياسر الدوسري شغّالة. دوس وابدأ يومك بالقرآن.", titleNamed: "صباحك قرآن يا {name} 📻", url: "/radio?play=1", lang: "ar" } satisfies PushMessage & { lang: PushLang }),
    en: JSON.stringify({ title: "Good morning, radio is on 📻", body: "Sheikh Yasser Al-Dosari's radio is live. Tap to start your day with the Quran.", titleNamed: "Good morning {name}, radio is on 📻", url: "/en/radio?play=1", lang: "en" } satisfies PushMessage & { lang: PushLang }),
  };
  for (let i = 0; i < keys.length; i += 50) {
    await Promise.all(
      keys.slice(i, i + 50).map(async (key) => {
        const r = await getFresh<WirdReminder>(key);
        if (!r) return;
        const local = localNow(r.tz, now);
        const [h, m] = r.time.split(":").map(Number);
        const due = h * 60 + m;
        if (!local || r.lastSent === local.date || local.minutes < due || local.minutes - due > 60) return;
        try {
          await webpush.sendNotification(r.subscription, payloads[r.lang === "en" ? "en" : "ar"], { TTL: 60 * 60, urgency: "high" });
          const target = radioKey(r.subscription.endpoint, wirdUtcHour(r, now));
          await putJson(target, { ...r, lastSent: local.date });
          if (target !== key) await deleteKey(key);
          sent++;
        } catch (err) {
          const code = (err as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) {
            await deleteKey(key);
            removed++;
          }
        }
      }),
    );
  }
  return { checked: keys.length, sent, removed };
}

/** جدول الإمامة مرة واحدة لكل تشغيل (الإمامة ورمضان الاتنين محتاجينه) */
const imamateSlots = memo(() => recordings.imamate(), 60 * 1000);

// ---------- إمامة الشيخ في الحرم ----------
// أول ما صلاة بإمامة الشيخ تبدأ (وقت الأذان بتوقيت مكة) بيتبعت إشعار فيه رابط البث المباشر.
// علامة في push/imamate-sent/ بتمنع إن نفس الصلاة يتبعتلها مرتين لو المهمة اشتغلت أكتر من مرة.

const IMAMATE_SENT_PREFIX = "push/imamate-sent/";
/** لو المهمة اتأخرت أكتر من كده عن بداية الصلاة، مبنبعتش (الصلاة غالبًا خلصت) */
const IMAMATE_LATE_MIN = 20;

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export async function sendDueImamateAlerts(now = new Date()): Promise<{ slot?: string; sent: number; removed: number; failed: number }> {
  const today = makkahToday(now);
  const nowMin = toMin(makkahTime(now));
  const slots = await imamateSlots();
  const slot = slots.find(
    (s) => !s.backup && s.date === today && s.start && nowMin >= toMin(s.start) && nowMin - toMin(s.start) <= IMAMATE_LATE_MIN,
  );
  if (!slot) return { sent: 0, removed: 0, failed: 0 };

  const marker = `${IMAMATE_SENT_PREFIX}${slot.date}-${slot.prayer}.json`;
  if (await getFresh(marker)) return { slot: marker, sent: 0, removed: 0, failed: 0 };
  // العلامة قبل الإرسال: لو مهمتين اشتغلوا مع بعض، التانية مش هتبعت تاني
  await putJson(marker, { sentAt: now.toISOString() });

  const result = await broadcast("imamate", {
    title: `بدأت ${prayerTitle(slot.prayer)} بإمامة الشيخ ياسر الدوسري`,
    body: "تابع البث المباشر من المسجد الحرام الآن",
    url: MAKKAH_LIVE_URL,
    en: {
      title: `${prayerTitle(slot.prayer, "en")} led by Sheikh Yasser Al-Dosari has started`,
      body: "Watch the live broadcast from Al-Masjid Al-Haram now",
      url: MAKKAH_LIVE_URL,
    },
  });
  return { slot: marker, ...result };
}

// ---------- تذكير ليالي رمضان ----------
// قبل ليلة الشيخ في رمضان بحوالي نص ساعة: "الليلة ١٥: الشيخ هيؤم التراويح الساعة ...".
// المهمة بتشتغل كل ٥ دقايق، فالتذكير بيتبعت في أول مرة تيجي بين ٣٥ و١٠ دقايق قبل البداية.

const RAMADAN_SENT_PREFIX = "push/ramadan-reminder/";
const REMIND_FROM_MIN = 35;
const REMIND_TO_MIN = 10;

export async function sendDueRamadanReminders(now = new Date()): Promise<{ slot?: string; sent: number; removed: number; failed: number }> {
  const today = makkahToday(now);
  const nowMin = toMin(makkahTime(now));
  const slots = await imamateSlots();
  const slot = slots.find((s) => {
    if (!s.ramadanNight || s.backup || s.date !== today || !s.start) return false;
    const before = toMin(s.start) - nowMin;
    return before <= REMIND_FROM_MIN && before >= REMIND_TO_MIN;
  });
  if (!slot) return { sent: 0, removed: 0, failed: 0 };

  const marker = `${RAMADAN_SENT_PREFIX}${slot.id}.json`;
  if (await getFresh(marker)) return { slot: marker, sent: 0, removed: 0, failed: 0 };
  await putJson(marker, { sentAt: now.toISOString() });

  const night = (slot.ramadanNight ?? 0).toLocaleString("ar-EG");
  const [h, m] = (slot.start ?? "0:0").split(":").map(Number);
  const time = `${(h % 12 || 12).toLocaleString("ar-EG")}:${m.toString().padStart(2, "0").replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d])} ${h < 12 ? "ص" : "م"}`;
  const result = await broadcast("ramadan", {
    title: `الليلة ${night} من رمضان: الشيخ ياسر الدوسري يؤم ${prayerTitle(slot.prayer)}`,
    body: `بعد حوالي نص ساعة، الساعة ${time} بتوقيت مكة. وهيوصلك إشعار تاني برابط البث أول ما الصلاة تبدأ.`,
    url: "/imamate",
    en: {
      title: `Night ${slot.ramadanNight} of Ramadan: Sheikh Yasser Al-Dosari leads ${prayerTitle(slot.prayer, "en")}`,
      body: `In about half an hour, at ${h % 12 || 12}:${m.toString().padStart(2, "0")} ${h < 12 ? "AM" : "PM"} Makkah time. You'll get another notification with the live link when the prayer starts.`,
    },
  });
  return { slot: marker, ...result };
}
