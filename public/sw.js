// Service worker الموقع:
// ١) التلاوات المحفوظة للاستماع بدون إنترنت: بتتشغّل من الجهاز (مع دعم التقديم والتأخير).
// ٢) الصفحات: من السيرفر دايمًا لو فيه نت (فمفيش نسخ قديمة)، ومن آخر نسخة محفوظة لو مفيش.
// ٣) ملفات الموقع الثابتة (JS و CSS والأيقونات): أساميها بتتغير مع كل تحديث، فتخزينها آمن.
// v2 للـ service worker نفسه (التلاوات العادية مبقتش بتعدّي عليه)، والكاش زي ما هو
const AUDIO = "yd-audio-v1";
const PAGES = "yd-pages-v1";
const STATIC = "yd-static-v1";

self.addEventListener("install", () => {
  // التجهيز للوضع بدون إنترنت مبقاش وقت التثبيت (كان بيزاحم أول فتحة): الصفحة بتطلبه بعد ما تهدى
  self.skipWaiting();
});

// الصفحة بتطلب تجهيز الوضع بدون إنترنت (مرة كل جلسة، وبعد حفظ أي تلاوة)
self.addEventListener("message", (event) => {
  const d = event.data;
  if (d === "warm-offline") event.waitUntil(warm());
  else if (d && d.type === "warm-offline") event.waitUntil(warm(Array.isArray(d.paths) ? d.paths : undefined));
});

/**
 * بيحفظ الرئيسية وصفحة المحفوظات، ومعاهم ملفات JS و CSS والخطوط اللي محتاجينها،
 * عشان الموقع يفتح وتقدر تشغّل المحفوظ حتى لو أول مرة تفتحه من غير نت.
 */
async function warm(paths = ["/", "/saved", "/en", "/en/saved"]) {
  const pages = await caches.open(PAGES);
  const assets = await caches.open(STATIC);
  const grab = async (url) => {
    if (await assets.match(url)) return null;
    const res = await fetch(url);
    if (!res.ok) return null;
    await assets.put(url, res.clone());
    return res;
  };
  for (const path of paths) {
    try {
      const res = await fetch(path, { cache: "no-store" });
      if (!res.ok) continue;
      const html = await res.clone().text();
      await pages.put(new URL(path, self.location.origin).href, res);
      const files = [...new Set(html.match(/\/_next\/static\/[^"'\s\\)]+\.(?:js|css)/g) || [])];
      await Promise.all(
        files.map(async (f) => {
          const r = await grab(f).catch(() => null);
          // الخطوط جوه ملفات CSS
          if (r && f.endsWith(".css")) {
            const css = await r.text();
            const fonts = [...new Set(css.match(/\/_next\/static\/media\/[^"')\s]+/g) || [])];
            await Promise.all(fonts.map((u) => grab(u).catch(() => null)));
          }
        }),
      );
    } catch {
      /* مفيش نت دلوقتي: نحاول المرة الجاية */
    }
  }
}
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // التلاوات: بنتدخّل بس في المحفوظة للاستماع بدون إنترنت (عليها علامة yd-offline).
  // الباقي بيتحمّل من السيرفر مباشرة: لو عدّى على الـ service worker، المتصفح ممكن يوقفه
  // في نص تلاوة طويلة (أو مع تحديث الموقع) فالصوت يقف فجأة
  if (url.searchParams.get("yd-offline") === "1") {
    event.respondWith(audio(req, url));
    return;
  }
  if (req.mode === "navigate" && url.origin === self.location.origin && !url.pathname.startsWith("/admin")) {
    event.respondWith(page(req));
    return;
  }
  if (url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/images/"))) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (url.hostname === "fonts.gstatic.com" || url.hostname === "fonts.googleapis.com") {
    event.respondWith(cacheFirst(req));
  }
});

/** تلاوة محفوظة؟ بنرجّعها من الجهاز، وبنقطع منها الجزء المطلوب لو المشغّل طلب Range */
async function audio(req, url) {
  url.searchParams.delete("yd-offline");
  const cache = await caches.open(AUDIO);
  const hit = await cache.match(url.href, { ignoreSearch: true });
  // مش موجودة (اتمسحت): من السيرفر بالرابط الأصلي
  if (!hit) return fetch(new Request(url.href, { headers: req.headers, mode: req.mode, credentials: req.credentials }));

  const range = req.headers.get("range");
  if (!range) return hit;
  // Blob بيتقطّع من الملف على الجهاز، من غير ما التلاوة كلها تتحمّل في الذاكرة مع كل طلب
  // (arrayBuffer كان بيحمّل ٤٠ ميجا كل شوية، والموبايل كان بيقفل الصفحة)
  const blob = await hit.blob();
  const size = blob.size;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  let start = m && m[1] ? Number(m[1]) : 0;
  let end = m && m[2] ? Number(m[2]) : size - 1;
  if (m && !m[1] && m[2]) {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  }
  end = Math.min(end, size - 1);
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": hit.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
}

/** الصفحة من السيرفر، ولو مفيش نت: آخر نسخة اتفتحت، وإلا صفحة المحفوظات */
async function page(req) {
  const cache = await caches.open(PAGES);
  try {
    const net = fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    // النت بطيء جدًا (أكتر من ٦ ثواني): آخر نسخة محفوظة من الصفحة لو موجودة، والجديدة بتتحفظ للمرة الجاية
    const slow = new Promise((resolve) => setTimeout(resolve, 6000)).then(() => cache.match(req, { ignoreSearch: true }));
    const res = await Promise.race([net, slow.then((hit) => hit || net)]);
    return res;
  } catch {
    // فتح التطبيق (الرئيسية) من غير نت: على المحفوظات علطول، لأن الرئيسية من غير نت مفيهاش حاجة تشتغل
    const path = new URL(req.url).pathname;
    if (path === "/" || path === "/en") {
      const saved = await cache.match(path === "/en" ? "/en/saved" : "/saved");
      if (saved) return saved;
    }
    return (
      (await cache.match(req, { ignoreSearch: true })) ||
      (await cache.match(new URL(req.url).pathname.startsWith("/en") ? "/en/saved" : "/saved")) ||
      (await cache.match("/saved")) ||
      new Response(offlinePage(new URL(req.url).pathname.startsWith("/en")), { headers: { "Content-Type": "text/html; charset=utf-8" } })
    );
  }
}

// آخر حل لو الصفحة ولا «المحفوظ» مش في الكاش: صفحة بشكل الموقع، بتحاول تاني لوحدها أول ما النت يرجع
function offlinePage(en) {
  const tx = en
    ? { dir: "ltr", lang: "en", title: "No internet connection", body: "This page isn't saved on your device. It will open by itself as soon as you're back online.", retry: "Try again", saved: "Saved recitations", savedHref: "/en/saved" }
    : { dir: "rtl", lang: "ar", title: "مفيش إنترنت", body: "الصفحة دي مش محفوظة على جهازك. هتفتح لوحدها أول ما النت يرجع.", retry: "حاول تاني", saved: "التلاوات المحفوظة", savedHref: "/saved" };
  return `<!doctype html><html lang="${tx.lang}" dir="${tx.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${tx.title}</title>
<style>:root{color-scheme:light dark;--bg:#F6F1E6;--fg:#14201B;--mu:#14201B99;--gold:#A9822F;--btn:#CDAA62;--ink:#1A1408}
@media (prefers-color-scheme:dark){:root{--bg:#0E1A16;--fg:#F4EEE1;--mu:#F4EEE1A6;--gold:#E7CD94}}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--fg);font:16px/1.8 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;text-align:center}
main{max-width:22rem}.ic{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--gold) 14%,transparent);color:var(--gold)}
h1{margin:0 0 6px;font-size:20px}p{margin:0 0 20px;color:var(--mu);font-size:14px}
.row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}a,button{min-height:44px;padding:0 20px;border-radius:999px;font:inherit;font-size:14px;font-weight:600;display:inline-flex;align-items:center;text-decoration:none;cursor:pointer}
button{border:0;background:var(--btn);color:var(--ink)}a{border:1px solid color-mix(in srgb,var(--fg) 20%,transparent);color:var(--fg)}</style></head>
<body><main><div class="ic"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2 8.5a15 15 0 0 1 4.2-2.7M9.6 5.1A15 15 0 0 1 22 8.5M5 12a10 10 0 0 1 3.3-2.1M13.4 9.3A10 10 0 0 1 19 12M8.5 15.5a5 5 0 0 1 7 0M3 3l18 18"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/></svg></div>
<h1>${tx.title}</h1><p>${tx.body}</p><div class="row"><button onclick="location.reload()">${tx.retry}</button><a href="${tx.savedHref}">${tx.saved}</a></div></main>
<script>addEventListener("online",function(){location.reload()})</script></body></html>`;
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
}

// ---------- الإشعارات ----------
self.addEventListener("push", (event) => {
  let msg = { title: "تلاوات الشيخ ياسر الدوسري", body: "", url: "/" };
  try {
    msg = { ...msg, ...event.data.json() };
  } catch {
    /* إشعار من غير بيانات */
  }
  event.waitUntil(
    personalize(msg).then((m) =>
    self.registration.showNotification(m.title, {
      body: m.body,
      icon: "/icons/icon-192.png",
      // أندرويد بيعرض الأيقونة دي بلون واحد في شريط الحالة: لازم شكل أبيض على خلفية شفافة
      badge: "/icons/badge-96.png",
      // صورة كبيرة لما الإشعار يتفتح (بتلفت النظر أكتر من الأيقونة لوحدها)
      ...(msg.image && { image: msg.image }),
      // هزّة قصيرة مرتين: الأندرويد بيعتبر الإشعار أهم، وبيلفت الانتباه حتى لو الموبايل صامت
      vibrate: [200, 100, 200],
      silent: false,
      timestamp: Date.now(),
      dir: msg.lang === "en" ? "ltr" : "rtl",
      lang: msg.lang === "en" ? "en" : "ar",
      data: { url: msg.url || "/" },
    })),
  );
});

/**
 * الإشعار بيكلّم صاحبه باسمه: الاسم متخزن على جهازه بس (الصفحة بتحطه في الكاش ده)،
 * والسيرفر مبيعرفوش. لو الإشعار جاي بصيغة خاصة بالاسم (titleNamed / bodyNamed فيها {name}) بنستخدمها،
 * وإلا بنبدأ الكلام باسمه: «يا إسلام، …».
 */
async function personalize(msg) {
  let name = "";
  try {
    const res = await (await caches.open("yd-meta")).match("/__yd/name");
    name = res ? (await res.text()).trim() : "";
  } catch {
    /* مفيش كاش: الإشعار زي ما هو */
  }
  if (!name || msg.personal === false) return msg;
  const fill = (t) => t.replace(/\{name\}/g, name);
  if (msg.titleNamed || msg.bodyNamed)
    return { ...msg, title: msg.titleNamed ? fill(msg.titleNamed) : msg.title, body: msg.bodyNamed ? fill(msg.bodyNamed) : msg.body };
  if (!msg.body) return { ...msg, title: msg.lang === "en" ? `${name}, ${msg.title}` : `يا ${name}، ${msg.title}` };
  return { ...msg, body: msg.lang === "en" ? `${name}, ${msg.body.charAt(0).toLowerCase()}${msg.body.slice(1)}` : `يا ${name}، ${msg.body}` };
}

// الضغط على الإشعار: لو الموقع مفتوح بنروح للصفحة فيه، وإلا بنفتحه
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  // رابط برّه الموقع (البث المباشر على يوتيوب): يفتح في نافذة جديدة على طول
  if (new URL(url).origin !== self.location.origin) {
    event.waitUntil(self.clients.openWindow(url));
    return;
  }
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const win = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (win) {
        await win.focus();
        return win.navigate(url);
      }
      return self.clients.openWindow(url);
    })(),
  );
});
