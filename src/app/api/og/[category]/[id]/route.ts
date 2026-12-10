import { recordings } from "@/lib/api";
import { getCategory } from "@/lib/categories";
import { getBytes, putBytes } from "@/lib/admin/r2";
import { recordingOgImage } from "@/lib/og/recordingImage";
import { ogVersion } from "@/lib/og/version";

/**
 * صورة المشاركة لكل تلاوة.
 * أول مرة بس بتتولد (~٠٫٨ ثانية CPU) وبتتحفظ على R2، وبعد كده بتتقري من R2 على طول (شبه من غير CPU).
 * والـ CDN بتاع Vercel بيخزنها كمان، فأغلب الطلبات مبتوصلش للسيرفر أصلًا.
 * مسح كاش الموقع (من الأدمن أو مع كل نشر) مبقاش بيخلّي الصور تتولد من جديد.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CACHE_LONG = "public, max-age=86400, s-maxage=31536000, immutable";
const CACHE_SHORT = "public, max-age=300, s-maxage=3600";

function png(body: ArrayBuffer, cache: string) {
  return new Response(body, { headers: { "Content-Type": "image/png", "Cache-Control": cache } });
}

export async function GET(
  _req: Request,
  props: { params: Promise<{ category: string; id: string }> }
) {
  const params = await props.params;
  const category = getCategory(params.category);
  const id = decodeURIComponent(params.id);
  const r = category ? (await recordings.list({ category: category.slug })).find((x) => x.id === id) : undefined;

  // تسجيل مش موجود: الصورة العامة، ومش بنحفظها
  if (!r) return png(await recordingOgImage(category, undefined).arrayBuffer(), CACHE_SHORT);

  const key = `og/rec/${r.category}/${r.id.replace(/[^A-Za-z0-9_-]/g, "_")}-${ogVersion(r)}.png`;
  const saved = await getBytes(key).catch(() => null);
  if (saved) return png(saved, CACHE_LONG);

  const img = await recordingOgImage(category, r).arrayBuffer();
  // لو الحفظ فشل، الصورة بتوصل برضه، وهتتحفظ المرة الجاية
  await putBytes(key, img, "image/png").catch((err) => console.warn("og: save failed", key, err));
  return png(img, CACHE_LONG);
}
