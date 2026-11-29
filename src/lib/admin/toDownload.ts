import { deleteKey, getFresh, listKeys, putJson } from "./r2";

/**
 * «للتحميل»: روابط تلاوات لقيتها على فيسبوك أو يوتيوب وانت بره، علشان تحمّلها بعدين من اللابتوب.
 * كل رابط في ملف لوحده على R2: admin/to-download/<الوقت>-<عشوائي>.json
 * (زي البلاغات: مفيش ملف واحد بيتقري ويتكتب، فلو ضفت من الموبايل واللابتوب مع بعض محدش يمسح التاني)
 */
export const TO_DOWNLOAD_PREFIX = "admin/to-download/";

export type LinkSource = "facebook" | "youtube" | "other";

export interface ToDownload {
  key: string;
  url: string;
  note?: string;
  source: LinkSource;
  createdAt: string;
}

const timeOf = (key: string) => Number(key.slice(key.lastIndexOf("/") + 1).split("-")[0]) || 0;

export function sourceOf(url: string): LinkSource {
  try {
    const host = new URL(url).hostname.replace(/^www\.|^m\.|^web\./, "");
    if (/(^|\.)(facebook\.com|fb\.watch|fb\.com)$/.test(host)) return "facebook";
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return "youtube";
  } catch {}
  return "other";
}

/** بيطلّع أول رابط من النص (لو لزقت البوست كله أو نص المشاركة) */
export function extractUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"'«»]+/i);
  if (!m) return null;
  try {
    const u = new URL(m[0].replace(/[).,،]+$/, ""));
    // بنشيل متغيرات التتبع علشان نفس الرابط ميتسجلش مرتين
    for (const p of [...u.searchParams.keys()]) if (/^(utm_|fbclid|si$|feature$|mibextid|rdid|share_url)/.test(p)) u.searchParams.delete(p);
    return u.toString();
  } catch {
    return null;
  }
}

export async function loadToDownload(): Promise<ToDownload[]> {
  const keys = (await listKeys(TO_DOWNLOAD_PREFIX)).sort((a, b) => timeOf(b) - timeOf(a)).slice(0, 300);
  const items = await Promise.all(keys.map((k) => getFresh<ToDownload>(k).catch(() => null)));
  return items.filter((x): x is ToDownload => !!x);
}

export async function countToDownload(): Promise<number> {
  try {
    return (await listKeys(TO_DOWNLOAD_PREFIX)).length;
  } catch {
    return 0;
  }
}

export async function addToDownload(url: string, note?: string): Promise<"ok" | "exists"> {
  const existing = await loadToDownload();
  if (existing.some((x) => x.url === url)) return "exists";
  const now = Date.now();
  const key = `${TO_DOWNLOAD_PREFIX}${now}-${Math.random().toString(36).slice(2, 8)}.json`;
  const item: ToDownload = { key, url, source: sourceOf(url), createdAt: new Date(now).toISOString(), ...(note && { note }) };
  await putJson(key, item);
  return "ok";
}

export async function removeToDownload(key: string): Promise<void> {
  if (!key.startsWith(TO_DOWNLOAD_PREFIX)) throw new Error("مفتاح غير صالح");
  await deleteKey(key);
}
