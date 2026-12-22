// Service worker الرابط القديم (yasser-dosari.vercel.app) بعد نقل الموقع لـ www.dosari-quran.com.
// الموقع القديم بقى صفحة تحويل ثابتة، فالـ service worker ده:
// ١) بيمسح كاش الصفحات والملفات القديمة، ومبيتدخّلش في أي طلب (كل فتحة بتوصل لصفحة التحويل).
// ٢) بيفضل يعرض الإشعارات للي اشتركوا من الرابط القديم، والضغط عليها بيعدّي على صفحة التحويل
//    (اللي بتنقل بيانات الزائر للدومين الجديد).
const SITE = "https://www.dosari-quran.com";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      await Promise.all(["yd-pages-v1", "yd-static-v1"].map((c) => caches.delete(c)));
      await self.clients.claim();
    })(),
  ),
);

self.addEventListener("push", (event) => {
  let msg = { title: "تلاوات الشيخ ياسر الدوسري", body: "", url: "/" };
  try {
    msg = { ...msg, ...event.data.json() };
  } catch {
    /* إشعار من غير بيانات */
  }
  const abs = (u) => (u && u.startsWith("/") ? SITE + u : u);
  event.waitUntil(
    self.registration.showNotification(msg.title, {
      body: msg.body,
      icon: SITE + "/icons/icon-192.png",
      badge: SITE + "/icons/badge-96.png",
      ...(msg.image && { image: abs(msg.image) }),
      vibrate: [200, 100, 200],
      silent: false,
      timestamp: Date.now(),
      dir: msg.lang === "en" ? "ltr" : "rtl",
      lang: msg.lang === "en" ? "en" : "ar",
      data: { url: msg.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // نفس المسار على الرابط القديم: صفحة التحويل بتنقل البيانات وتودّي على نفس الصفحة في الدومين الجديد
  event.waitUntil(self.clients.openWindow(new URL(event.notification.data?.url || "/", self.location.origin).href));
});
