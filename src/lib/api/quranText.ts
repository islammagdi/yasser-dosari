import { AYAH_COUNTS } from "@/lib/wirdJuz";
/**
 * نص السورة (الرسم العثماني) من alquran.cloud، وتوقيت كل آية في تسجيل الشيخ من mp3quran.
 * النص والتوقيتات مش بيتغيّروا، فبيتخزنوا شهر.
 */
import { SURAH_NAMES } from "@/lib/quran";

const MONTH = 60 * 60 * 24 * 30;
const READ_ID = process.env.MP3QURAN_RECITER_ID ?? "92";

export interface Ayah {
  n: number;
  text: string;
}

export interface AyahTiming {
  /** رقم الآية، و0 لو فيه جزء قبل أول آية (البسملة أو الاستعاذة) */
  ayah: number;
  /** بالمللي ثانية */
  start: number;
  end: number;
}

export interface SurahText {
  /** البسملة بتتعرض لوحدها فوق السورة (ماعدا الفاتحة والتوبة) */
  basmala: boolean;
  ayahs: Ayah[];
}

/** النص من الرد بتاع alquran.cloud، والبسملة لوحدها (بيستخدمها السيرفر والمتصفح) */
export function parseSurahText(surah: number, json: unknown): SurahText {
  const { data } = json as { data: { ayahs: { numberInSurah: number; text: string }[] } };
  if (!data?.ayahs?.length) throw new Error("empty surah");
  const ayahs = data.ayahs.map((a) => ({ n: a.numberInSurah, text: a.text.trim() }));

  // أول آية في كل سورة (ماعدا الفاتحة) بتيجي والبسملة في أولها: نفصلها
  let basmala = false;
  if (surah !== 1 && ayahs[0]?.text.startsWith("بِسْمِ")) {
    const words = ayahs[0].text.split(/\s+/);
    ayahs[0] = { ...ayahs[0], text: words.slice(4).join(" ") };
    basmala = true;
  }
  return { basmala, ayahs };
}

export const surahTextUrl = (surah: number) => `https://api.alquran.cloud/v1/surah/${surah}/quran-uthmani`;

/**
 * الخدمة ساعات بترفض لو جالها طلبات كتير مرة واحدة (429) أو بتتأخر: نحاول ٣ مرات بمهلة.
 * لو فشلت برضه، الصفحة بتجيب النص من المتصفح (QuranReaderLive)، عشان صفحة الخطأ متتخزنش شهر.
 */
export async function surahText(surah: number): Promise<SurahText> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(surahTextUrl(surah), { next: { revalidate: MONTH }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`alquran.cloud ${res.status}`);
      return parseSurahText(surah, await res.json());
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }
  throw last;
}

/**
 * ترجمة معاني الآيات بالإنجليزي (Saheeh International) من alquran.cloud، للنسخة الإنجليزي.
 * بترجع مصفوفة بترتيب الآيات (الفهرس = رقم الآية - 1)، أو [] لو الخدمة وقعت.
 */
export async function surahTranslation(surah: number): Promise<string[]> {
  try {
    const res = await fetch(`https://api.alquran.cloud/v1/surah/${surah}/en.sahih`, { next: { revalidate: MONTH } });
    if (!res.ok) return [];
    const { data } = (await res.json()) as { data: { ayahs: { numberInSurah: number; text: string }[] } };
    const out: string[] = [];
    for (const a of data.ayahs) out[a.numberInSurah - 1] = a.text.trim();
    return out;
  } catch {
    return [];
  }
}

export interface SurahInfo {
  n: number;
  name: string;
  /** عدد الآيات (0 لو الـ API مش متاح) */
  ayahs: number;
  type?: "مكية" | "مدنية";
}

/** فهرس السور: الاسم وعدد الآيات ومكية ولا مدنية. لو الـ API وقع، الأسماء بس */
export async function surahIndex(): Promise<SurahInfo[]> {
  const fallback = SURAH_NAMES.map((name, i) => ({ n: i + 1, name, ayahs: AYAH_COUNTS[i] ?? 0 }));
  try {
    const res = await fetch("https://api.alquran.cloud/v1/surah", { next: { revalidate: MONTH } });
    if (!res.ok) return fallback;
    const { data } = (await res.json()) as { data: { number: number; numberOfAyahs: number; revelationType: string }[] };
    const byN = new Map(data.map((s) => [s.number, s]));
    return fallback.map((s) => {
      const d = byN.get(s.n);
      return d
        ? { ...s, ayahs: d.numberOfAyahs, type: d.revelationType === "Medinan" ? ("مدنية" as const) : ("مكية" as const) }
        : s;
    });
  } catch {
    return fallback;
  }
}

export async function surahTimings(surah: number): Promise<AyahTiming[]> {
  const res = await fetch(`https://www.mp3quran.net/api/v3/ayat_timing?surah=${surah}&read=${READ_ID}`, {
    next: { revalidate: MONTH },
  });
  if (!res.ok) throw new Error(`ayat_timing ${res.status}`);
  const raw = (await res.json()) as Record<string, unknown>[];
  return raw
    .map((t) => ({
      ayah: Number(t.ayah),
      start: Number(t.start_time ?? t.start),
      end: Number(t.end_time ?? t.end),
    }))
    .filter((t) => Number.isFinite(t.ayah) && Number.isFinite(t.start) && Number.isFinite(t.end) && t.end > t.start);
}