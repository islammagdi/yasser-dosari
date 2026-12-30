/**
 * الأسئلة الشائعة: كلام بسيط لأي حد مش متعوّد على التكنولوجيا، ومعاه صور من الموقع نفسه.
 * الأرقام في الصور (١، ٢) هي نفس ترتيب الخطوات.
 * الصور في public/faq وأبعادها هنا (بالبكسل الحقيقي ÷ ٢) علشان الصفحة متتهزّش وهي بتحمّل.
 */

type T = { ar: string; en: string };

export interface FaqShot {
  src: string;
  w: number;
  h: number;
  alt: T;
  /** «الشكل ممكن يختلف شوية»: للرسومات التقريبية لقوايم المتصفح */
  approx?: boolean;
}

export interface FaqItem {
  id: string;
  q: T;
  /** فقرة قبل الخطوات */
  intro?: T;
  steps?: T[];
  shots?: FaqShot[];
  /** ملاحظة صغيرة في الآخر */
  note?: T;
  /** زرار حقيقي جوه الإجابة: تثبيت التطبيق أو تفعيل الإشعارات */
  widget?: "install" | "notify";
  links?: { href: string; label: T }[];
}

export interface FaqGroup {
  id: string;
  title: T;
  items: FaqItem[];
}

const shot = (name: string, w: number, h: number, ar: string, en: string, approx = false): FaqShot => ({
  src: `/faq/${name}.webp`,
  w,
  h,
  alt: { ar, en },
  approx,
});

export const FAQ: FaqGroup[] = [
  {
    id: "start",
    title: { ar: "أول مرة على الموقع", en: "First time here" },
    items: [
      {
        id: "listen",
        q: { ar: "إزاي أسمع تلاوة؟", en: "How do I listen to a recitation?" },
        steps: [
          { ar: "افتح أي تلاوة من الرئيسية، أو من «التلاوات» في الشريط اللي تحت.", en: "Open any recitation from the home page, or from “Recitations” in the bottom bar." },
          { ar: "دوس على زرار «استمع».", en: "Tap the “Listen” button." },
          {
            ar: "هيظهرلك المشغّل تحت الشاشة. منه توقّف وتكمّل، والتلاوة بتفضل شغالة حتى لو فتحت صفحة تانية.",
            en: "The player appears at the bottom of the screen. Pause and resume from there; the recitation keeps playing even if you open another page.",
          },
        ],
        shots: [
          shot("play", 390, 356, "زرار «استمع» في صفحة التلاوة", "The “Listen” button on a recitation page"),
          shot("player", 390, 244, "المشغّل تحت الشاشة", "The player at the bottom of the screen"),
        ],
        note: { ar: "لو قفلت الموقع ورجعت، التلاوة بتكمّل من المكان اللي وقفت عنده.", en: "If you close the site and come back, the recitation continues from where you stopped." },
      },
      {
        id: "search",
        q: { ar: "إزاي أدوّر على سورة معيّنة؟", en: "How do I find a specific surah?" },
        steps: [
          { ar: "دوس على العدسة اللي فوق.", en: "Tap the magnifier icon at the top." },
          { ar: "اكتب اسم السورة، زي «الكهف» أو «يس»، وهتظهرلك كل تلاوات الشيخ ليها.", en: "Type the surah name, like “Al-Kahf” or “Yasin”, and you’ll see all of the Sheikh’s recitations of it." },
        ],
        shots: [shot("search", 390, 220, "زرار البحث فوق الصفحة", "The search button at the top of the page")],
      },
      {
        id: "more",
        q: { ar: "فين باقي أقسام الموقع؟", en: "Where are the other sections?" },
        intro: {
          ar: "دوس على «المزيد» في آخر الشريط اللي تحت. هتلاقي: التلاوات بالسور، وجدول الإمامة، وقوايم التشغيل، والمحفوظات اللي بتشتغل من غير نت.",
          en: "Tap “More” at the end of the bottom bar. You’ll find recitations by surah, the imamate schedule, your playlists, and recitations saved for offline listening.",
        },
        shots: [shot("more", 390, 600, "قايمة «المزيد»", "The “More” menu")],
      },
      {
        id: "radio",
        q: { ar: "يعني إيه «الإذاعة»؟", en: "What is the “Radio”?" },
        intro: {
          ar: "تلاوات الشيخ شغالة ورا بعض من غير ما تختار حاجة، زي الراديو بالظبط. دوس «الإذاعة» في الشريط اللي تحت وسيبها شغالة.",
          en: "The Sheikh’s recitations play one after another without you choosing anything, just like a radio. Tap “Radio” in the bottom bar and let it play.",
        },
        shots: [shot("radio", 390, 244, "زرار الإذاعة في الشريط اللي تحت", "The Radio button in the bottom bar")],
      },
    ],
  },
  {
    id: "app",
    title: { ar: "التطبيق والإشعارات", en: "App and notifications" },
    items: [
      {
        id: "install",
        q: { ar: "إزاي أنزّل الموقع على موبايلي زي التطبيق؟", en: "How do I install the site on my phone like an app?" },
        intro: {
          ar: "مش محتاج متجر التطبيقات. الموقع نفسه بيتثبّت على الشاشة الرئيسية لموبايلك، ويفتح من أيقونة زي أي تطبيق.",
          en: "You don’t need an app store. The site itself installs on your phone’s home screen and opens from an icon like any app.",
        },
        widget: "install",
        steps: [
          {
            ar: "لو فاتح الموقع من جوه ChatGPT أو إنستجرام أو فيسبوك: افتحه الأول في المتصفح. دوس على ⋮ أو ••• واختار «فتح في المتصفح».",
            en: "If you opened the site from inside ChatGPT, Instagram or Facebook, open it in your browser first: tap ⋮ or ••• and choose “Open in browser”.",
          },
          {
            ar: "على أندرويد (سامسونج وغيره): دوس على «ثبّت التطبيق» في الرئيسية. ولو مش ظاهر: من Chrome دوس على ⋮ فوق، واختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».",
            en: "On Android (Samsung and others): tap “Install the app” on the home page. If it isn’t there: in Chrome, tap ⋮ at the top and choose “Install app” or “Add to Home screen”.",
          },
          {
            ar: "على الآيفون: لازم من Safari. دوس على زرار المشاركة تحت، واختار «إضافة إلى الشاشة الرئيسية»، وبعدين «إضافة».",
            en: "On iPhone: it has to be Safari. Tap the Share button at the bottom, choose “Add to Home Screen”, then “Add”.",
          },
        ],
        shots: [
          shot("install-android", 390, 400, "قايمة Chrome على أندرويد: ⋮ ثم «تثبيت التطبيق»", "Chrome menu on Android: ⋮ then “Install app”", true),
          shot("install-ios", 390, 360, "قايمة المشاركة في Safari على الآيفون", "The Share menu in Safari on iPhone", true),
        ],
      },
      {
        id: "apk-blocked",
        q: { ar: "نزّلت ملف التطبيق (APK) والموبايل مش راضي يثبّته؟", en: "I downloaded the app file (APK) and my phone won’t install it?" },
        intro: {
          ar: "ده طبيعي مع أي تطبيق مش من Play Store: أندرويد بيوقفه احتياطًا. التطبيق آمن، وهو نفس الموقع في أيقونة. اتبع الخطوة اللي تخص الرسالة اللي ظهرتلك:",
          en: "This is normal for any app that isn’t from the Play Store: Android blocks it as a precaution. The app is safe; it’s the same site in an icon. Follow the step that matches the message you see:",
        },
        steps: [
          {
            ar: "«لأسباب أمنية، غير مسموح بتثبيت تطبيقات غير معروفة من هذا المصدر»: دوس «الإعدادات»، وفعّل «السماح من هذا المصدر»، وارجع دوس «تثبيت».",
            en: "“For your security, your phone isn’t allowed to install unknown apps from this source”: tap “Settings”, turn on “Allow from this source”, then go back and tap “Install”.",
          },
          {
            ar: "سامسونج («تم حظر التثبيت بواسطة Auto Blocker» أو «الحماية التلقائية»): افتح الإعدادات ← «الأمان والخصوصية» ← «Auto Blocker»، واقفله، وثبّت التطبيق، وبعدين رجّعه شغال تاني.",
            en: "Samsung (“Blocked by Auto Blocker”): open Settings → “Security and privacy” → “Auto Blocker”, turn it off, install the app, then turn it back on.",
          },
          {
            ar: "رسالة Google Play Protect («تطبيق غير معروف»): دوس «مزيد من التفاصيل» ثم «التثبيت على أي حال».",
            en: "A Google Play Protect message (“Unknown app”): tap “More details”, then “Install anyway”.",
          },
        ],
        note: {
          ar: "بعد التثبيت رجّع أي إعداد قفلته زي ما كان. والتطبيق بيتحدّث لوحده مع الموقع، مش محتاج تنزّله تاني.",
          en: "After installing, switch back any setting you turned off. The app updates itself with the site, so you won’t need to download it again.",
        },
      },
      {
        id: "notify",
        q: { ar: "إزاي يوصلني إشعار بكل تلاوة جديدة؟", en: "How do I get notified about new recitations?" },
        steps: [
          { ar: "دوس على «فعّل الإشعارات».", en: "Tap “Turn on notifications”." },
          { ar: "الموبايل هيسألك: اختار «سماح».", en: "Your phone will ask: choose “Allow”." },
        ],
        widget: "notify",
        shots: [shot("notify", 390, 504, "زرار «فعّل الإشعارات»", "The “Turn on notifications” button")],
        note: {
          ar: "على الآيفون: ثبّت الموقع الأول (السؤال اللي فوق)، وافتحه من الأيقونة، وبعدين فعّل الإشعارات. ولو عايز تقفلها: نفس الزرار، واختار «إيقاف الإشعارات».",
          en: "On iPhone: install the site first (the question above), open it from the icon, then turn notifications on. To turn them off: same button, then “Turn off notifications”.",
        },
      },
      {
        id: "imamate",
        q: { ar: "إزاي أعرف الشيخ هيصلّي في الحرم إمتى؟", en: "How do I know when the Sheikh leads prayer in Makkah?" },
        intro: {
          ar: "من «المزيد» افتح «جدول الإمامة». ولو عايز المواعيد تنزل في تقويم موبايلك وينبّهك قبلها: دوس على «تقويم Google»، وكل موعد جديد هيتضاف لوحده.",
          en: "From “More”, open “Imamate schedule”. To get the times in your phone’s calendar with a reminder: tap “Google Calendar”, and every new time is added automatically.",
        },
        shots: [shot("imamate", 390, 444, "زرار «تقويم Google» في صفحة الإمامة", "The “Google Calendar” button on the imamate page")],
      },
    ],
  },
  {
    id: "listening",
    title: { ar: "الاستماع", en: "Listening" },
    items: [
      {
        id: "offline",
        q: { ar: "إزاي أسمع من غير إنترنت؟", en: "How do I listen without internet?" },
        steps: [
          { ar: "افتح التلاوة وانت متوصّل بالنت.", en: "Open the recitation while you’re connected." },
          { ar: "دوس على «حفظ للاستماع بدون إنترنت»، واستنى لحد ما يخلص.", en: "Tap “Save for offline listening” and wait until it finishes." },
          { ar: "بعد كده هتلاقيها في «المزيد» ← «المحفوظات (بدون إنترنت)».", en: "You’ll then find it under “More” → “Saved (offline)”." },
        ],
        shots: [shot("offline", 390, 264, "زرار «حفظ للاستماع بدون إنترنت»", "The “Save for offline listening” button")],
        note: { ar: "تلاوات الفيديو اللي من يوتيوب مبتتحفظش.", en: "Video recitations from YouTube can’t be saved." },
      },
      {
        id: "favorites",
        q: { ar: "إزاي أحتفظ بتلاوة بحبها؟", en: "How do I keep a recitation I like?" },
        steps: [
          { ar: "القلب: يحطّها في «المفضلة».", en: "The heart adds it to “Favorites”." },
          { ar: "الزرار اللي جنبه: يحطّها في قايمة تشغيل بتعملها بنفسك، زي «تلاوات الفجر».", en: "The button next to it adds it to a playlist you make yourself, like “Fajr recitations”." },
        ],
        shots: [shot("save", 390, 296, "زرار المفضلة وزرار قايمة التشغيل", "The favorite and playlist buttons")],
        note: { ar: "هتلاقيهم بعد كده في «المزيد» ← «قوايم التشغيل».", en: "You’ll find them later under “More” → “Playlists”." },
      },
      {
        id: "khatma",
        q: { ar: "إزاي أختم المصحف بصوت الشيخ؟", en: "How do I complete the Quran in the Sheikh’s voice?" },
        intro: {
          ar: "في الرئيسية فيه كارت «ورد يومي لختم المصحف». اختار هتختم في قد إيه (أسبوع، شهر، شهرين…)، وكل يوم هيجهّزلك وردك، وتقدر تفعّل إشعار يفكّرك بيه.",
          en: "On the home page there’s a “Daily portion” card. Choose how long you want (a week, a month, two months…), and each day your portion is ready, with an optional reminder.",
        },
        shots: [shot("khatma", 390, 352, "اختيار مدة الختمة", "Choosing the khatma length")],
        note: { ar: "تقدّمك محفوظ على موبايلك.", en: "Your progress is saved on your phone." },
      },
      {
        id: "share",
        q: { ar: "إزاي أبعت تلاوة لحد؟", en: "How do I send a recitation to someone?" },
        steps: [
          { ar: "«مشاركة»: يفتحلك كل التطبيقات اللي ممكن تبعت منها.", en: "“Share” opens every app you can send from." },
          { ar: "«واتساب»: يبعتها على واتساب على طول.", en: "“WhatsApp” sends it on WhatsApp directly." },
        ],
        shots: [shot("share", 390, 264, "زرار المشاركة وزرار واتساب", "The Share and WhatsApp buttons")],
        note: {
          ar: "لو سمعت جزء وعايز تبعته من نفس الدقيقة: علّم على «شارك من الدقيقة» قبل ما تبعت.",
          en: "To send it from the minute you’re at: tick “Share from this minute” before sending.",
        },
      },
    ],
  },
  {
    id: "help",
    title: { ar: "مشاكل وحلول", en: "Problems and fixes" },
    items: [
      {
        id: "not-playing",
        q: { ar: "التلاوة مش بتشتغل أو بتقف لوحدها", en: "The recitation won’t play or keeps stopping" },
        steps: [
          { ar: "اتأكد إن النت شغال.", en: "Check that your internet is on." },
          { ar: "دوس تشغيل تاني، هيحاول يحمّلها من الأول.", en: "Tap play again; it will try loading it from the start." },
          { ar: "لو لسه: اقفل الموقع وافتحه تاني.", en: "If not: close the site and open it again." },
          { ar: "لو المشكلة في تلاوة واحدة بس، بلّغ عنها (السؤال اللي تحت).", en: "If it’s only one recitation, report it (the next question)." },
        ],
      },
      {
        id: "report",
        q: { ar: "إزاي أبلّغ عن مشكلة في تلاوة؟", en: "How do I report a problem with a recitation?" },
        steps: [
          { ar: "في صفحة التلاوة، دوس على «بلّغ عن مشكلة في التلاوة».", en: "On the recitation page, tap “Report a problem with this recitation”." },
          { ar: "اختار المشكلة، واكتب تفاصيل لو حابب، ودوس «ابعت البلاغ».", en: "Choose the problem, add details if you like, and tap “Send report”." },
        ],
        shots: [
          shot("report", 390, 284, "زرار «بلّغ عن مشكلة في التلاوة»", "The report button"),
          shot("report-form", 390, 644, "شاشة البلاغ", "The report form"),
        ],
        note: {
          ar: "البلاغ مش بيوصلنا منه اسمك ولا رقمك، فمنقدرش نرد عليك منه. لو عندك سؤال أو عايز رد، كلّمنا من «تواصل معنا».",
          en: "Reports don’t include your name or number, so we can’t reply to them. For a question or a reply, use “Contact us”.",
        },
        links: [{ href: "/contact", label: { ar: "تواصل معنا", en: "Contact us" } }],
      },
      {
        id: "new-phone",
        q: { ar: "غيّرت موبايلي، إزاي أنقل المفضلة والختمة؟", en: "I changed my phone. How do I move my favorites and khatma?" },
        intro: {
          ar: "المفضلة والقوايم والختمة محفوظة على موبايلك بس. علشان تنقلها:",
          en: "Favorites, playlists and your khatma are saved on your phone only. To move them:",
        },
        steps: [
          { ar: "على الموبايل القديم افتح «نقل بياناتي» (في آخر أي صفحة)، ودوس «إرسال الكود»، وابعته لنفسك على واتساب.", en: "On the old phone open “Move my data” (at the bottom of any page), tap “Send the code”, and send it to yourself on WhatsApp." },
          { ar: "على الموبايل الجديد افتح نفس الصفحة، والصق الكود.", en: "On the new phone open the same page and paste the code." },
        ],
        shots: [shot("transfer", 390, 700, "صفحة «نقل بياناتي»", "The “Move my data” page")],
        links: [{ href: "/transfer", label: { ar: "افتح «نقل بياناتي»", en: "Open “Move my data”" } }],
      },
      {
        id: "official",
        q: { ar: "الموقع ده رسمي؟ وهل بيتدفع فيه حاجة؟", en: "Is this site official? Does it cost anything?" },
        intro: {
          ar: "الموقع مجاني بالكامل ومن غير إعلانات، وهو جهد تطوعي، ومش تابع للشيخ ولا لأي جهة رسمية. والتلاوات من مصادرها أو بإذن أصحابها.",
          en: "The site is completely free with no ads. It’s a volunteer effort, not affiliated with the Sheikh or any official body. Recitations come from their sources or with their owners’ permission.",
        },
        links: [{ href: "/about#sources", label: { ar: "المصادر", en: "Sources" } }],
      },
    ],
  },
];

/** نص الإجابة كله كسطر واحد (للـ JSON-LD اللي بيقراه Google و ChatGPT) */
export function faqAnswerText(it: FaqItem, lang: "ar" | "en"): string {
  const parts = [it.intro?.[lang], ...(it.steps ?? []).map((s, i) => `${i + 1}. ${s[lang]}`), it.note?.[lang]];
  return parts.filter(Boolean).join(" ");
}
