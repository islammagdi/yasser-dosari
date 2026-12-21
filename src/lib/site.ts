/**
 * رابط الموقع الأساسي، من غير / في الآخر.
 * بيستخدمه الـ layout (صور المشاركة) والـ sitemap والـ robots، فلازم يبقى مصدر واحد.
 */
export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/$/, "");

/**
 * الرابط القديم للموقع (قبل الدومين). الزوار اللي يفتحوه بيتنقلوا للدومين الجديد ومعاهم بياناتهم
 * (components/DomainMove)، طالما NEXT_PUBLIC_SITE_URL دومين غيره.
 */
export const OLD_HOST = "yasser-dosari.vercel.app";

/**
 * رابط البث المباشر من المسجد الحرام، بيظهر في الهيرو وقت إمامة الشيخ.
 * حط هنا الرابط الرسمي اللي اخترته؛ لو فاضي، الزرار مش بيظهر.
 */
export const MAKKAH_LIVE_URL = "https://www.youtube.com/channel/UCos52azQNBgW63_9uDJoPDA/live";

/** بريد التواصل: بيظهر في صفحة "عن الموقع"، وبيتستخدم للاقتراحات لو مفيش نموذج */
export const CONTACT_EMAIL = "imagdi.swe@gmail.com";

/**
 * رابط نموذج الاقتراحات (Google Form مثلًا). لو فاضي، زرار "اقترح تحسينًا" بيفتح إيميل جاهز بعنوان.
 */
export const FEEDBACK_URL = "https://forms.gle/LhuNCer8U3yyCmcV9";

export const feedbackHref =
  FEEDBACK_URL ||
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("اقتراح لموقع تلاوات الشيخ ياسر الدوسري")}`;
  
/**
 * مصدر تلاوات الفروض والتراويح والخطب: بإذن صاحب القناة، بشرط ذكر اسمها ورابطها.
 * بيظهر في صفحة كل تلاوة منها، وفي صفحة "عن الموقع".
 */
export const SOURCE_CHANNEL = {
  name: "تلاوات ياسر الدوسري إمام الحرم المكي",
  url: "https://www.youtube.com/@telawatyasseer1",
};

/** التسجيل جاي من القناة دي؟ (فيديوهاتها كلها IDs بتبدأ بـ yt-، ما عدا نسخة فيديو المصحف) */
export const isFromChannel = (id: string) => id.startsWith("yt-") && !id.startsWith("yt-mushaf-");
/** حساب الموقع على إنستجرام: بيظهر في الفوتر وصفحة التواصل وصور الستوري والريلز */
export const INSTAGRAM = { handle: "tilawat.dosari", url: "https://www.instagram.com/tilawat.dosari/" };

/** قناة الموقع على واتساب */
export const WHATSAPP_CHANNEL = "https://whatsapp.com/channel/0029VbEbxgR5Ui2Uu79Bf22T";

/** رقم واتساب للتواصل المباشر (بصيغة دولية من غير +) */
export const WHATSAPP_NUMBER = "201140187813";
export const whatsappChat = `https://wa.me/${WHATSAPP_NUMBER}`;

/**
 * الروابط اللي الزائر بيشاركها من الموقع بتتعلّم ?src=share، عشان الإحصائيات تعرف قد إيه المشاركة بتجيب ناس جداد
 * (من غيرها بتتحسب «مباشر»). الإحصائيات بتشيل المصدر من الرابط أول ما يتسجّل، فاللي يعيد المشاركة بيبعت رابط نضيف.
 */
export function shareUrl(url: string, src = "share"): string {
  try {
    const u = new URL(url);
    if (!u.searchParams.has("src")) u.searchParams.set("src", src);
    return u.toString();
  } catch {
    return url;
  }
}
