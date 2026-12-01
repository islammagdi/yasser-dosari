import { clipFileUrl, loadClips } from "@/lib/clips";
import { siteUrl } from "@/lib/site";

/**
 * خريطة الفيديوهات لجوجل: كل مقطع من «مقتطفات» بصفحته (/clips?c=…) وصورته وملفه،
 * عشان المقاطع تظهر في تبويب الفيديوهات في البحث.
 * الـ sitemap العادية في Next 14 مبتدعمش الفيديو، فدي معمولة XML بإيدينا.
 * بتتحدّث كل ساعة، وفورًا مع أي رفع أو تعديل مقطع (refreshClips في actions).
 */
export const revalidate = 3600;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export async function GET() {
  const clips = await loadClips();

  const urls = clips.flatMap((c) => {
    const video = clipFileUrl(c.videoKey);
    const thumb = clipFileUrl(c.posterKey);
    // جوجل بيرفض الفيديو من غير صورة مصغّرة
    if (!video || !thumb) return [];
    const title = c.title.slice(0, 100);
    const description = (c.description || `مقتطف للشيخ ياسر الدوسري: ${c.title}`).slice(0, 2048);
    return [
      `  <url>
    <loc>${esc(`${siteUrl}/clips?c=${encodeURIComponent(c.id)}`)}</loc>
    <video:video>
      <video:thumbnail_loc>${esc(thumb)}</video:thumbnail_loc>
      <video:title>${esc(title)}</video:title>
      <video:description>${esc(description)}</video:description>
      <video:content_loc>${esc(video)}</video:content_loc>
      <video:publication_date>${esc(c.createdAt)}</video:publication_date>
      <video:family_friendly>yes</video:family_friendly>${c.tag ? `\n      <video:tag>${esc(c.tag)}</video:tag>` : ""}
    </video:video>
  </url>`,
    ];
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${urls.join("\n")}
</urlset>
`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
