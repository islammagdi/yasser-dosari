/**
 * Digital Asset Links: بيثبت لأندرويد إن التطبيق (TWA) تبع الموقع ده، فبيفتح من غير شريط اللينك اللي فوق.
 * البصمة دي عامة (مش سر): بصمة شهادة التوقيع، والمفتاح نفسه عند صاحب الموقع بس.
 * التطبيق الأساسي (dosari-quran.com) لما يطلع: يتضاف هنا كعنصر تاني بالـ package والبصمة بتوعه.
 */
const APPS = [
  {
    // التطبيق التجريبي «الدوسري (تجربة)» على نسخة app-v2
    package_name: "com.dosariquran.preview",
    sha256_cert_fingerprints: ["1B:F0:27:34:AF:CA:4D:4E:16:06:3D:92:91:27:F5:C9:62:5F:65:CE:59:F4:50:02:6A:BB:03:29:C6:EF:2D:84"],
  },
];

export const dynamic = "force-static";

export const GET = () =>
  new Response(
    JSON.stringify(APPS.map((app) => ({ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", ...app } }))),
    { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } },
  );
