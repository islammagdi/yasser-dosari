// دومين ملفات الصوت (R2): صور أغلفة التسجيلات الخاصة بتترفع جنب الصوت
const audioHost = (() => {
  try {
    return new URL(process.env.AUDIO_BASE_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // دومين الصوتيات للمتصفح: عشان التلاوات المحفوظة من غير نت تتحفظ تاني على الدومين الجديد بعد النقل
  env: { NEXT_PUBLIC_AUDIO_BASE: process.env.AUDIO_BASE_URL ?? "" },
  images: {
    // الصور بتتعرض زي ما هي من غير سيرفر تحسين الصور (Vercel بيحسب عليه، وCloudflare محتاج خدمة مدفوعة له)
    // الأغلفة أصلًا كانت unoptimized، والفرق بس في صورة الشيخ في الهيرو
    unoptimized: true,
    // صور الفيديوهات المصغّرة من يوتيوب، وأغلفة التسجيلات الخاصة من R2
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com" },
      ...(audioHost ? [{ protocol: "https", hostname: audioHost }] : []),
    ],
  },
    // اللغة: التحويل بيحصل في طبقة الـ routing بتاعة Vercel من غير ما أي function تشتغل
  async redirects() {
    return [
      { source: "/ar", destination: "/", permanent: true },
      // صفحات موسم رمضان (برانش ui-redesign) لما البرودكشن يرجع للتصميم العادي: كل لينك اتشارك يفضل شغال
      { source: "/clips/ramadan", destination: "/clips", permanent: true },
      { source: "/en/clips/ramadan", destination: "/en/clips", permanent: true },
      { source: "/imamate/ramadan", destination: "/imamate", permanent: true },
      { source: "/en/imamate/ramadan", destination: "/en/imamate", permanent: true },
      // صور المشاركة المولّدة بتفضل على /ar/... لإن Next بيكتب رابطها بالمسار الداخلي
      { source: "/ar/:path((?!.*opengraph-image$).*)", destination: "/:path", permanent: true },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/ar" },
        {
          source: "/:path((?!en(?:/|$)|ar(?:/|$)|api(?:/|$)|admin(?:/|$)|_next/|.*\\..*).+)",
          destination: "/ar/:path",
        },
      ],
    };
  },
};

export default nextConfig;
