/** رقم النسخة اللي شغّالة على السيرفر دلوقتي (التطبيق بيقارنه بنسخته عشان يعرف إن فيه تحديث) */
export const dynamic = "force-dynamic";

export const GET = () =>
  Response.json({ build: process.env.NEXT_PUBLIC_BUILD_ID ?? "" }, { headers: { "Cache-Control": "no-store" } });
