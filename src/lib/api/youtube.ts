import { adminManifest } from "@/lib/admin/manifest";
import { r2Enabled } from "@/lib/admin/r2";
import type { Category, LectureType, Prayer, Recording } from "@/types";
import { hijriDateLabel } from "@/lib/labels";
import { normalizeArabic } from "@/lib/format";
import { SURAH_NAMES, surahName } from "@/lib/quran";
import { catalogRecordings, loadCatalog } from "@/lib/admin/catalog";
import { cache } from "react";

// الكتالوج وملف الصوت بيتقروا مرة واحدة لكل طلب، حتى لو الصفحة طلبت كل الأقسام
// (فهرس السور بيطلب ١٠، والرئيسية حوالي ٢٢). الكاش ده بيتمسح بعد كل طلب.
const siteCatalog = cache(loadCatalog);
const siteManifest = cache(() => audioManifest());

/**
 * الفروض والتراويح والخطب من قناة يوتيوب (YouTube Data API v3).
 * القوايم بتتصنّف تلقائيًا من اسمها: "فروض شهر ..." ← فروض، "رمضان/تراويح" ← تراويح، "خطب/محاضرات" ← محاضرات.
 */
const API = "https://www.googleapis.com/youtube/v3";
const KEY = process.env.YOUTUBE_API_KEY;
const CHANNEL_ID = process.env.YOUTUBE_CHANNEL_ID ?? "UClncV9OLPto_MinRzGfjr2g";
/** المصحف المرتل من إنتاج المركز السعودي للتلاوات القرآنية (قناة المركز على يوتيوب) */
const MUSHAF_PLAYLIST = process.env.YOUTUBE_MUSHAF_PLAYLIST ?? "PLbi9UdPlMRS635t0pMgYJARJGYu4BAhe8";
/** البيانات بتتحدّث كل ٦ ساعات */
// قايمة يوتيوب نادرًا ما بتتغير، والرفع الجديد بيعدّي على اللوحة (revalidateTag)
const REVALIDATE = 60 * 60 * 24 * 7;

export const youtubeEnabled = () => Boolean(KEY);

interface YtPage<T> {
  items?: T[];
  nextPageToken?: string;
}
interface YtPlaylist {
  id: string;
  snippet: { title: string };
}
interface YtItem {
  snippet: {
    title: string;
    publishedAt: string;
        resourceId: { videoId: string };
    position?: number;
    thumbnails?: Record<string, { url: string }>;
  };
}

async function fetchAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  let pageToken = "";
  do {
    const res = await fetch(`${API}/${path}&maxResults=50&pageToken=${pageToken}&key=${KEY}`, {
      next: { revalidate: REVALIDATE },
    });
    if (!res.ok) throw new Error(`YouTube ${res.status}`);
    const page = (await res.json()) as YtPage<T>;
    out.push(...(page.items ?? []));
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

// ---------- قراءة العناوين ----------

/** أرقام إنجليزي، ومن غير علامات اتجاه النص اللي يوتيوب بيحطها */
function clean(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const MONTHS: [RegExp, number][] = [
  [/محرم/, 1],
  [/صفر/, 2],
  [/ربيع\s*(الأول|الاول)/, 3],
  [/ربيع\s*(الآخر|الاخر|الثاني)/, 4],
  [/جمادى\s*(الأولى|الاولى)/, 5],
  [/جمادى\s*(الآخرة|الاخرة|الثانية)/, 6],
  [/رجب/, 7],
  [/شعبان/, 8],
  [/رمضان/, 9],
  [/شوال/, 10],
  [/(ذو|ذي)\s*القعدة/, 11],
  [/(ذو|ذي)\s*ال?حجة/, 12],
];
const monthFrom = (s: string) => MONTHS.find(([re]) => re.test(s))?.[1];
const yearFrom = (s: string) => {
  const m = s.match(/(1[34]\d{2})/);
  return m ? Number(m[1]) : undefined;
};

/** "2-4-1448" أو "7 محرم 1448" أو "3-ذو القعدة-1443" أو "غرة صفر 1442" */
function dateFrom(t: string): { day?: number; month?: number; year?: number } {
  let m = t.match(/(\d{1,2})\s*[-/]\s*(\d{1,2})\s*[-/]\s*(1[34]\d{2})/);
  if (m) return { day: +m[1], month: +m[2], year: +m[3] };
  m = t.match(/(\d{1,2}|غرة)[\s-]+([^\d|~]{3,16}?)[\s-]+(1[34]\d{2})/);
  if (m) {
    const month = monthFrom(m[2]);
    if (month) return { day: m[1] === "غرة" ? 1 : +m[1], month, year: +m[3] };
  }
  // أيام الحج المعروفة بالاسم
  const hajj = /يوم التروية/.test(t) ? 8 : /يوم عرفة/.test(t) ? 9 : /عيد الأضحى/.test(t) ? 10 : undefined;
  if (hajj) return { day: hajj, month: 12, year: yearFrom(t) };
  return {};
}

type PrayerKey = Prayer;
const PRAYER_NAMES: Record<PrayerKey, string> = { fajr: "الفجر", maghrib: "المغرب", isha: "العشاء", istisqa: "الاستسقاء", kusuf: "الكسوف", khusuf: "الخسوف", jumuah: "الجمعة", eid: "العيد" };

function prayersFrom(t: string): PrayerKey[] {
  const list: PrayerKey[] = [];
  if (/فجر/.test(t)) list.push("fajr");
  if (/مغرب|العشائين/.test(t)) list.push("maghrib");
  if (/عشاء|عشائية|العشائين/.test(t)) list.push("isha");
  if (/صلاة الجمعة/.test(t)) list.push("jumuah");
  if (/صلاة العيد|عيد الفطر|عيد الأضحى/.test(t) && /صلاة/.test(t)) list.push("eid");
  if (/استسقاء/.test(t)) list.push("istisqa");
  if (/كسوف/.test(t)) list.push("kusuf");
  if (/خسوف/.test(t)) list.push("khusuf");
  return list;
}

/** اسم الصلاة زي ما بيظهر: «صلاة العشاء» أو «صلاتا المغرب والعشاء». اللوحة بتستخدمه لما تغيّر الصلاة بإيدك */
export function prayerLabel(list: PrayerKey[]): string {
  if (list.length === 0) return "فروض اليوم";
  const names = list.map((p) => PRAYER_NAMES[p]).join(" و");
  return list.length === 1 ? `صلاة ${names}` : list.length === 2 ? `صلاتا ${names}` : `صلوات ${names}`;
}

const NIGHT_WORDS = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة", "التاسعة", "العاشرة"];
function nightFrom(t: string): number | undefined {
  const m = t.match(/ليل[ةه]\s*(\d{1,2})/) ?? t.match(/(\d{1,2})\s*[-\s]\s*(رمضان|9\s*-\s*1[34]\d{2})/);
  if (m) return +m[1];
  const i = NIGHT_WORDS.findIndex((w) => t.includes(`الليلة ${w}`));
  return i >= 0 ? i + 1 : undefined;
}

/** وصف التلاوة: الجزء اللي قبل آخر "|"، من غير اسم الشيخ والتاريخ */
function describe(t: string): string {
  const parts = t.split(/\s*[|~]\s*/).filter(Boolean);
  const d = parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] ?? "";
  return d
    .replace(/(?:لفضيلة الشيخ|فضيلة الشيخ|لل?شيخ|الشيخ)?\s*:?\s*(?:أ\.?\s*د\.?|د\.?)?\s*ياسر\s*(?:بن\s*راشد\s*)?الدوسري/g, "")
    .replace(/\d{1,2}\s*[-/]\s*\d{1,2}\s*[-/]\s*1[34]\d{2}\s*(هـ)?/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s|:،.-]+|[\s|:،.-]+$/g, "")
    .trim();
}

function classify(title: string): { category: Category; lectureType?: LectureType } | null {
  if (/^فروض/.test(title)) return { category: "fard" };
  if (/خطب/.test(title)) return { category: "lectures", lectureType: "khutbah" };
  if (/محاضرات|دروس/.test(title)) return { category: "lectures", lectureType: "lesson" };
  if (/المصحف المرتل/.test(title)) return null; // المصحف جاي من mp3quran
  if (/رمضان|تراويح|ليالي/.test(title)) return { category: "taraweeh" };
  return null;
}

function toRecording(item: YtItem, playlistTitle: string, cls: { category: Category; lectureType?: LectureType }): Recording | null {
  const raw = item.snippet.title;
  if (/^(Private|Deleted) video$/i.test(raw)) return null;
  const t = clean(raw);
  const videoId = item.snippet.resourceId.videoId;
  const th = item.snippet.thumbnails ?? {};
  const date = dateFrom(t);
  const year = date.year ?? yearFrom(playlistTitle);
  const description = describe(t);

  const base = {
    id: `yt-${videoId}`,
    youtubeId: videoId,
    audioUrl: "",
    imageUrl: (th.high ?? th.medium ?? th.default)?.url,
    addedAt: item.snippet.publishedAt,
    // العنوان الأصلي كامل للبحث، عشان أي كلمة فيه تتلاقي حتى لو مش ظاهرة في الكارت
    searchText: t,
  };

  if (cls.category === "fard") {
    const prayers = prayersFrom(t);
    return {
      ...base,
      category: "fard",
      title: "",
      subtitle: description || undefined,
      prayer: prayers.find((p): p is Prayer => p !== "jumuah"),
      prayerLabel: prayerLabel(prayers),
      hijriYear: year,
      hijriMonth: date.month ?? monthFrom(playlistTitle),
      hijriDay: date.day,
    };
  }
  if (cls.category === "taraweeh") {
    return {
      ...base,
      category: "taraweeh",
      title: description || t,
      subtitle: description || undefined,
      hijriYear: year,
      night: nightFrom(t),
      ...(/تهجد|قيام الليل/.test(t) && { nightPrayer: "tahajjud" as const }),
    };
  }
  if (cls.category === "rare") {
    return {
      ...base,
      category: "rare",
      title: description || t,
      subtitle: hijriDateLabel(date.day, date.month, date.year) || undefined,
      hijriYear: date.year,
      hijriMonth: date.month,
      hijriDay: date.day,
    };
  }
  return {
    ...base,
    category: "lectures",
    lectureType: cls.lectureType,
    title: description || t,
    subtitle: hijriDateLabel(date.day, date.month, date.year) || undefined,
    hijriYear: date.year,
    hijriMonth: date.month,
    hijriDay: date.day,
  };
}

/**
 * تسجيلات قسم: من الكتالوج (لوحة التحكم) لو اتعمل، وإلا من بلاي ليستات القناة زي الأول.
 * في الحالتين، اللي ليه ملف صوت على R2 بيتشغّل صوت.
 */
export async function fetchYoutube(category: Category): Promise<Recording[]> {
  const [catalog, manifest] = await Promise.all([siteCatalog(), siteManifest()]);
  const list = catalog ? catalogRecordings(catalog, category) : await fetchFromPlaylists(category);
  return list.map((r) => withAudio(r, manifest));
}

/** بيبني تسجيل من عنوان فيديو، بنفس قواعد قراءة العناوين (التاريخ والصلاة والوصف) */
export function recordingFromTitle(
  videoId: string,
  title: string,
  publishedAt: string | undefined,
  cls: { category: Category; lectureType?: LectureType },
): Recording | null {
  return toRecording(
    {
      snippet: {
        title,
        publishedAt: publishedAt ?? "",
        resourceId: { videoId },
        thumbnails: { high: { url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` } },
      },
    },
    "",
    cls,
  );
}

/** التقسيم القديم من البلاي ليستات: بيتستخدم قبل الكتالوج، ولزرار "إضافة الناقص" في اللوحة */
export async function fetchFromPlaylists(category: Category): Promise<Recording[]> {
  const playlists = await fetchAll<YtPlaylist>(`playlists?part=snippet&channelId=${CHANNEL_ID}`);
  const matching = playlists
    .map((p) => ({ p, title: clean(p.snippet.title), cls: classify(clean(p.snippet.title)) }))
    .filter((x) => x.cls?.category === category);

  const lists = await Promise.all(
    matching.map(async ({ p, title, cls }) =>
      (await fetchAll<YtItem>(`playlistItems?part=snippet&playlistId=${p.id}`)).map((it) => toRecording(it, title, cls!)),
    ),
  );

  // نفس الفيديو ممكن يكون في أكتر من قايمة
  const seen = new Set<string>();
  return lists.flat().filter((r): r is Recording => {
    if (!r || seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
}

// ---------- الصوت من R2 ----------

/** الرابط العام للـ bucket (من غير / في الآخر). لو فاضي، كل التسجيلات بتفضل يوتيوب */
const AUDIO_BASE = (process.env.AUDIO_BASE_URL ?? "").replace(/\/$/, "");

/** manifest.json في الـ bucket: ID فيديو يوتيوب ← اسم ملف الصوت ومدته، وعنوانه وتاريخه لو اتنزّل بالـ bat الجديد */
export type AudioManifest = Record<string, { file: string; duration?: number; title?: string; uploadedAt?: string; image?: string }>;

export async function audioManifest(): Promise<AudioManifest> {
  if (!AUDIO_BASE) return {};
  // من R2 مباشرة لو المفاتيح موجودة: بيتحدّث أول ما لوحة التحكم ترفع تسجيل (revalidateTag)
  // بدل ما نستنى ساعة أو cache بتاع r2.dev
  if (r2Enabled()) {
    const fresh = await adminManifest();
    if (Object.keys(fresh).length) return fresh;
  }
  try {
    // بيتقري كل ساعة، فإضافة ملفات جديدة مش محتاجة deploy
    const res = await fetch(`${AUDIO_BASE}/manifest.json`, { next: { revalidate: REVALIDATE } });
    if (!res.ok) return {};
    return (await res.json()) as AudioManifest;
  } catch {
    // الفهرس مش متاح: نكمّل بيوتيوب بدل ما الصفحة تقع
    return {};
  }
}

function withAudio(r: Recording, manifest: AudioManifest): Recording {
  // تسجيلات يوتيوب بالـ ID بتاع الفيديو، والتسجيلات الخاصة باسمها (custom-...)
  const entry = manifest[r.youtubeId ?? r.id];
  if (!entry?.file) return r;
  return {
    ...r,
    // من غير youtubeId المشغّل بيتعامل معاه كصوت: خلفية وشاشة قفل ومن غير لوحة الفيديو
    youtubeId: undefined,
    audioUrl: `${AUDIO_BASE}/${entry.file.replace(/^\//, "")}`,
    durationSec: entry.duration || r.durationSec,
    // غلاف التسجيل الخاص: صورة بنفس اسم الملف في فولدر custom
    imageUrl: r.imageUrl ?? (entry.image ? `${AUDIO_BASE}/${entry.image}` : undefined),
  };
}

// ---------- المصحف المرتل (فيديو) ----------

/** أسماء السور مرتبة من الأطول للأقصر، عشان "سورة ق" متتلخبطش مع "سورة قريش" */
// الـ regex بيتبني مرة واحدة لكل سورة، مش مع كل فيديو
const SURAH_PATTERNS = SURAH_NAMES.map((name, i) => {
  const key = normalizeArabic(name);
  return { n: i + 1, key, re: new RegExp(`سوره\\s*${key}(?![\\u0600-\\u06FF])`) };
}).sort((a, b) => b.key.length - a.key.length);

function surahFrom(title: string): number | undefined {
  const t = normalizeArabic(title);
  return SURAH_PATTERNS.find(({ re }) => re.test(t))?.n;
}

export async function fetchYoutubeMushaf(): Promise<Recording[]> {
  const items = await fetchAll<YtItem>(`playlistItems?part=snippet&playlistId=${MUSHAF_PLAYLIST}`);
  const seen = new Set<number>();
  const out: Recording[] = [];
  for (const it of items) {
    if (/^(Private|Deleted) video$/i.test(it.snippet.title)) continue;
    const t = clean(it.snippet.title);
    // رقم السورة من العنوان، ولو مش واضح نعتمد على ترتيب الفيديو في القايمة
    const n = surahFrom(t) ?? (it.snippet.position ?? -1) + 1;
    if (n < 1 || n > 114 || seen.has(n)) continue;
    seen.add(n);
    const th = it.snippet.thumbnails ?? {};
    out.push({
      id: `yt-mushaf-${it.snippet.resourceId.videoId}`,
      category: "mushaf",
      surah: n,
      title: `سورة ${surahName(n)}`,
      subtitle: "إنتاج المركز السعودي للتلاوات القرآنية",
      versionLabel: "المركز السعودي",
      youtubeId: it.snippet.resourceId.videoId,
      audioUrl: "",
      imageUrl: (th.high ?? th.medium ?? th.default)?.url,
      searchText: t,
    });
  }
  // اللي اتحوّل لصوت على R2 بيتشغّل صوت، زي الفروض والتراويح
  const manifest = await siteManifest();
  return out.sort((a, b) => (a.surah ?? 0) - (b.surah ?? 0)).map((r) => withAudio(r, manifest));
}