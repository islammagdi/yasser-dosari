import { OLD_HOST } from "@/lib/site";
import { unstable_cache } from "next/cache";
import { K, VID_SINCE, lastDays, pipeline, statsEnabled } from "./redis";

export interface Ranked {
  key: string;
  label: string;
  count: number;
}

export interface StatsReport {
  days: string[];
  visitors: number[];
  pageviews: number[];
  plays: number[];
  totals: { visitors: number; people: number; pageviews: number; plays: number; clipViews: number };
  /** الزوار في نفس المدة اللي قبلها (للمقارنة) */
  prevVisitors: number;
  online: number;
  pages: Ranked[];
  recordings: Ranked[];
  clips: Ranked[];
  countries: Ranked[];
  referrers: Ranked[];
  devices: Ranked[];
  langs: Ranked[];
  events: Record<string, number>;
  /** زوار المدة دي اللي كانوا موجودين في المدة اللي قبلها كمان */
  returning: number | null;
  /** أول يوم «رجعوا تاني» بتتحسب منه */
  returningFrom: string;
  /** أول صفحة في الزيارة */
  landing: Ranked[];
  /** الصفحات اللي الناس اشتركت منها في الإشعارات */
  subscribedFrom: Ranked[];
  /** كل مصدر: كام زيارة جت منه، وكام تشغيل حصل في الزيارات دي */
  sources: { key: string; label: string; visits: number; plays: number }[];
}

const ONLINE_MS = 5 * 60_000;

/** ZRANGE ... WITHSCORES بيرجع [عضو، رقم، عضو، رقم...] */
function pairs(v: unknown): [string, number][] {
  if (!Array.isArray(v)) return [];
  const out: [string, number][] = [];
  for (let i = 0; i + 1 < v.length; i += 2) out.push([String(v[i]), Number(v[i + 1])]);
  return out;
}

function hash(v: unknown): Record<string, number> {
  const o: Record<string, number> = {};
  if (Array.isArray(v)) for (let i = 0; i + 1 < v.length; i += 2) o[String(v[i])] = Number(v[i + 1]);
  return o;
}

const top = (m: Map<string, number>, n: number) =>
  [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([key, count]) => ({ key, label: key, count }));

const COUNTRY = new Intl.DisplayNames(["ar"], { type: "region" });
const countryName = (code: string) => {
  try {
    return COUNTRY.of(code) ?? code;
  } catch {
    return code;
  }
};

const DEVICE: Record<string, string> = { mobile: "موبايل", tablet: "تابلت", desktop: "كمبيوتر" };
const LANG: Record<string, string> = { ar: "العربية", en: "English" };
const REF: Record<string, string> = {
  direct: "مباشر (رابط محفوظ أو مكتوب)",
  [OLD_HOST]: "الرابط القديم (vercel.app)",
  "vercel.com": "لوحة Vercel (غالبًا إنت)",
  "instagram.com": "إنستجرام",
  "facebook.com": "فيسبوك",
  "google.com": "جوجل",
  "youtube.com": "يوتيوب",
  "t.co": "إكس (تويتر)",
  "web.telegram.org": "تيليجرام",
  "chatgpt.com": "ChatGPT",
  "chat.openai.com": "ChatGPT",
  "perplexity.ai": "Perplexity",
  "gemini.google.com": "Gemini",
  "copilot.microsoft.com": "Copilot",
  "claude.ai": "Claude",
  "bing.com": "بينج",
  "duckduckgo.com": "DuckDuckGo",
  "yandex.ru": "ياندكس",
};

/** أسماء الروابط المتعلّمة (?src=...) */
const TAGS: Record<string, string> = {
  instagram: "إنستجرام (البايو)",
  story: "إنستجرام (الستوري)",
  ig: "إنستجرام",
  whatsapp: "واتساب",
  wa: "واتساب",
  facebook: "فيسبوك",
  fb: "فيسبوك",
  telegram: "تيليجرام",
  tiktok: "تيك توك",
  youtube: "يوتيوب",
  push: "الإشعارات",
  radio: "إشعار الإذاعة",
  weekly: "إشعار أحسن مقطع في الأسبوع",
  share: "مشاركة من الموقع",
  // مساعدات الذكاء الاصطناعي بتحط utm_source=chatgpt.com، والنقطة بتتشال وهو بيتسجّل
  chatgptcom: "ChatGPT",
  chatgpt: "ChatGPT",
  perplexity: "Perplexity",
  perplexityai: "Perplexity",
  copilot: "Copilot",
  gemini: "Gemini",
};

function refLabel(key: string): string {
  if (key.startsWith("src:")) {
    const v = key.slice(4);
    return `${TAGS[v] ?? v} · ?src=${v}`;
  }
  return REF[key] ?? key;
}

/**
 * التقرير بيتحفظ دقيقتين: فتح اللوحة أو تغيير المدة أو الـ refresh مش بيقرا كل الأيام من Redis كل مرة
 * (مدة ٩٠ يوم كانت بتكلّف أكتر من ألف أمر في الفتحة الواحدة).
 */
export async function loadStats(range: number): Promise<StatsReport | null> {
  if (!statsEnabled()) return null;
  return unstable_cache(() => readStats(range), ["stats-report", String(range)], { revalidate: 120 })();
}

async function readStats(range: number): Promise<StatsReport | null> {
  const days = lastDays(range);
  const prev = lastDays(range * 2).slice(0, range);
  const now = Date.now();

  // أوامر كل يوم بالترتيب ده، وبعدها الإجماليات
  const perDay = ["pv", "uv", "pages", "plays", "clips", "ev", "ctry", "ref", "dev", "lang", "land", "refPlays", "refVisits", "subPages"] as const;
  const cmds: (string | number)[][] = [];
  for (const d of days) {
    cmds.push(["GET", K.pv(d)], ["PFCOUNT", K.uv(d)]);
    cmds.push(["ZRANGE", K.pages(d), 0, 199, "REV", "WITHSCORES"]);
    cmds.push(["ZRANGE", K.plays(d), 0, 199, "REV", "WITHSCORES"]);
    cmds.push(["ZRANGE", K.clips(d), 0, 199, "REV", "WITHSCORES"]);
    cmds.push(["HGETALL", K.ev(d)]);
    cmds.push(["ZRANGE", K.ctry(d), 0, 99, "REV", "WITHSCORES"]);
    cmds.push(["ZRANGE", K.ref(d), 0, 99, "REV", "WITHSCORES"]);
    cmds.push(["HGETALL", K.dev(d)], ["HGETALL", K.lang(d)]);
    cmds.push(["ZRANGE", K.land(d), 0, 99, "REV", "WITHSCORES"]);
    cmds.push(["ZRANGE", K.refPlays(d), 0, 99, "REV", "WITHSCORES"]);
    cmds.push(["ZRANGE", K.refVisits(d), 0, 99, "REV", "WITHSCORES"]);
    cmds.push(["ZRANGE", K.subPages(d), 0, 99, "REV", "WITHSCORES"]);
  }
  const tail = cmds.length;
  cmds.push(["PFCOUNT", ...days.map(K.uv)]);
  cmds.push(["PFCOUNT", ...prev.map(K.uv)]);
  cmds.push(["PFCOUNT", ...days.map(K.pp)]);
  cmds.push(["ZREMRANGEBYSCORE", K.live, 0, now - ONLINE_MS]);
  cmds.push(["ZCARD", K.live]);
  // اتحاد المدتين: الراجعين = الحالي + اللي قبله − الاتحاد
  cmds.push(["PFCOUNT", ...days.map(K.uv), ...prev.map(K.uv)]);

  const res = await pipeline(cmds);
  const n = perDay.length;

  const pages = new Map<string, number>();
  const recs = new Map<string, number>();
  const clips = new Map<string, number>();
  const ctry = new Map<string, number>();
  const refs = new Map<string, number>();
  const devs = new Map<string, number>();
  const langs = new Map<string, number>();
  const land = new Map<string, number>();
  const refPlays = new Map<string, number>();
  const refVisits = new Map<string, number>();
  const subPages = new Map<string, number>();
  const events: Record<string, number> = {};
  const visitors: number[] = [];
  const pageviews: number[] = [];
  const plays: number[] = [];
  const bump = (m: Map<string, number>, k: string, c: number) => m.set(k, (m.get(k) ?? 0) + c);

  days.forEach((_, i) => {
    const r = res.slice(i * n, i * n + n);
    pageviews.push(Number(r[0]) || 0);
    visitors.push(Number(r[1]) || 0);
    for (const [k, c] of pairs(r[2])) bump(pages, k, c);
    let dayPlays = 0;
    for (const [k, c] of pairs(r[3])) {
      bump(recs, k, c);
      dayPlays += c;
    }
    plays.push(dayPlays);
    for (const [k, c] of pairs(r[4])) bump(clips, k, c);
    for (const [k, c] of Object.entries(hash(r[5]))) events[k] = (events[k] ?? 0) + c;
    for (const [k, c] of pairs(r[6])) bump(ctry, k, c);
    for (const [k, c] of pairs(r[7])) bump(refs, k, c);
    for (const [k, c] of Object.entries(hash(r[8]))) bump(devs, k, c);
    for (const [k, c] of Object.entries(hash(r[9]))) bump(langs, k, c);
    for (const [k, c] of pairs(r[10])) bump(land, k, c);
    for (const [k, c] of pairs(r[11])) bump(refPlays, k, c);
    for (const [k, c] of pairs(r[12])) bump(refVisits, k, c);
    for (const [k, c] of pairs(r[13])) bump(subPages, k, c);
  });

  const topPages = top(pages, 15);
  const topRecs = top(recs, 15);
  const topClips = top(clips, 10);
  const topLand = top(land, 10);
  const topSub = top(subPages, 10);

  // أسماء الصفحات والتسجيلات
  const fields = [
    ...topPages.map((p) => `p:${p.key}`),
    ...topRecs.map((r) => `r:${r.key}`),
    ...topClips.map((c) => `c:${c.key}`),
    ...topLand.map((p) => `p:${p.key}`),
    ...topSub.map((p) => `p:${p.key}`),
  ];
  const names = fields.length ? ((await pipeline([["HMGET", K.titles, ...fields]]))[0] as (string | null)[] | null) ?? [] : [];
  // العنوان من غير اللي بعد «|» (اسم الموقع و«بدون إعلانات»)
  const strip = (t: string) => t.split(" | ")[0].trim();
  let j = 0;
  for (const list of [topPages, topRecs, topClips, topLand, topSub]) {
    for (const item of list) {
      const t = names[j++];
      if (t) item.label = strip(t);
    }
  }
  for (const p of [...topPages, ...topLand, ...topSub]) if (p.key === "/") p.label = "الرئيسية";
  const cur = Number(res[tail]) || 0;
  const before = Number(res[tail + 1]) || 0;
  const union = Number(res[tail + 5]) || 0;

  return {
    days,
    visitors,
    pageviews,
    plays,
    totals: {
      visitors: Number(res[tail]) || 0,
      people: Number(res[tail + 2]) || 0,
      pageviews: pageviews.reduce((a, b) => a + b, 0),
      plays: plays.reduce((a, b) => a + b, 0),
      clipViews: [...clips.values()].reduce((a, b) => a + b, 0),
    },
    prevVisitors: Number(res[tail + 1]) || 0,
    online: Number(res[tail + 4]) || 0,
    pages: topPages,
    recordings: topRecs,
    clips: topClips,
    countries: top(ctry, 12).map((c) => ({ ...c, label: countryName(c.key) })),
    referrers: top(refs, 10).map((r) => ({ ...r, label: refLabel(r.key) })),
    devices: top(devs, 3).map((d) => ({ ...d, label: DEVICE[d.key] ?? d.key })),
    langs: top(langs, 2).map((l) => ({ ...l, label: LANG[l.key] ?? l.key })),
    events,
    // قبل الرقم الثابت مينفعش نعرف مين رجع، فبنقول «لسه» بدل ٠٪
    returning: prev[0] >= VID_SINCE ? (union ? Math.max(0, Math.min(cur, cur + before - union)) : 0) : null,
    returningFrom: VID_SINCE,
    landing: topLand,
    subscribedFrom: topSub,
    sources: top(refVisits, 8).map((r) => ({ key: r.key, label: refLabel(r.key), visits: r.count, plays: refPlays.get(r.key) ?? 0 })),
  };
}
