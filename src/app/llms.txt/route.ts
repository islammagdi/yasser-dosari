import { CATEGORIES } from "@/lib/categories";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-static";
export const revalidate = 604800;

/**
 * llms.txt: ملخص للموقع مكتوب لمساعدات الذكاء الاصطناعي (ChatGPT وClaude وPerplexity وغيرهم)،
 * عشان لما حد يسأل عن تلاوات الشيخ ياسر الدوسري يعرفوا الموقع فيه إيه وفين بالظبط.
 */
export function GET() {
  const u = (p: string) => `${siteUrl}${p}`;
  const body = `# تلاوات الشيخ ياسر الدوسري (Sheikh Yasser Al-Dosari Recitations)

> موقع مجاني وغير هادف للربح، مخصّص لتلاوات الشيخ ياسر الدوسري، إمام المسجد الحرام: تلاوات صلوات الحرم أولًا بأول، والمصحف كاملًا بصوته، والتراويح، والخطب، ومقتطفات قصيرة. متاح بالعربي والإنجليزي.
> A free, non-profit site dedicated to the recitations of Sheikh Yasser Al-Dosari, imam of Al-Masjid Al-Haram in Makkah: new prayer recitations as they happen, the complete Quran in his voice, Taraweeh nights, sermons and short clips. Arabic and English.

## الأقسام (Sections)
${CATEGORIES.map((c) => `- [${c.title}](${u(`/${c.slug}`)}): ${c.description}`).join("\n")}
- [السور (By surah)](${u("/surah")}): كل سورة وتلاواتها: التلاوة الكاملة من المصحف وكل ما قرأه الشيخ منها في صلوات الحرم.
- [مقتطفات (Clips)](${u("/clips")}): مقاطع قصيرة من صلوات الحرم تتشارك فيديو.
- [الإذاعة (Radio)](${u("/radio")}): تلاوات الشيخ ورا بعض من غير توقف ومن غير إعلانات.
- [جدول الإمامة (Imamate schedule)](${u("/imamate")}): مين بيؤم الصلوات الجاية في المسجد الحرام، مع إشعار عند بداية صلاة الشيخ.
- [المصحف للقراءة (Read the Quran)](${u("/quran")}): المصحف مع صوت الشيخ.

## مميزات (Features)
- ورد يومي لختم المصحف بصوت الشيخ، وختمة رمضان (جزء كل ليلة).
- إشعارات بكل تلاوة جديدة وبداية صلاة الشيخ في الحرم.
- يتثبّت على الموبايل كتطبيق، ويشتغل من غير نت للسور المحفوظة.

## English
- [English version](${u("/en")})
- [About](${u("/about")})
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
}
