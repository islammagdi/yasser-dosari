/**
 * مشاركة قايمة بلينك. القوايم محفوظة على جهاز الزائر بس، فاللينك نفسه بيشيل القايمة:
 * الاسم، والـ ID (عشان الكوفر يطلع بنفس اللون عند اللي استلمه)، وأرقام التلاوات.
 * الكلام ده بيتضغط (deflate) ويتحوّل لـ base64url، فاللينك بيفضل قصير.
 * أول حرف: z = مضغوط، j = من غير ضغط (متصفحات قديمة ملهاش CompressionStream).
 * فك اللينك بيحصل على السيرفر في playlistShare.server.ts
 */
export interface SharedPlaylist {
  /** الاسم */
  n: string;
  /** ID القايمة الأصلي */
  k: string;
  /** أرقام التلاوات بالترتيب */
  i: string[];
}

export const SHARE_MAX_ITEMS = 300;

function toB64url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function encodeShare(p: SharedPlaylist): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify({ ...p, i: p.i.slice(0, SHARE_MAX_ITEMS) }));
  if (typeof CompressionStream !== "undefined") {
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw" as CompressionFormat));
      return `z${toB64url(new Uint8Array(await new Response(stream).arrayBuffer()))}`;
    } catch {
      /* المتصفح مش بيدعم deflate-raw: من غير ضغط */
    }
  }
  return `j${toB64url(bytes)}`;
}
