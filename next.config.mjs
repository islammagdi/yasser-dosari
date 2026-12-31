// دومين ملفات الصوت (R2): صور أغلفة التسجيلات الخاصة بتترفع جنب الصوت
const audioHost = (() => {
  try {
    return new URL(process.env.AUDIO_BASE_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

// رقم النسخة: بيتحسب مرة واحدة للبيلد كله (Next بيقرا الملف ده أكتر من مرة، فبنثبّته في البيئة)
process.env.NEXT_PUBLIC_BUILD_ID ||= process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA || Date.now().toString(36);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // دومين الصوتيات للمتصفح: عشان التلاوات المحفوظة من غير نت تتحفظ تاني على الدومين الجديد بعد النقل
  env: {
    NEXT_PUBLIC_AUDIO_BASE: process.env.AUDIO_BASE_URL ?? "",
    // رقم النسخة: بيتغيّر مع كل بيلد. التطبيق المفتوح بيقارنه بالسيرفر عشان يعرف إن فيه تحديث نزل
    NEXT_PUBLIC_BUILD_ID: process.env.NEXT_PUBLIC_BUILD_ID,
  },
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
