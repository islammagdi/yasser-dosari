import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE } from "@/lib/admin/session";
import { DAY_TTL, K, dayKey, pipeline, statsEnabled, type Cmd } from "@/lib/stats/redis";
import { clientCountry, clientIp } from "@/lib/clientInfo";

/**
 * استقبال أحداث الإحصائيات (/api/t). بيرد على طول بـ 204، والكتابة في Redis في نفس الطلب.
 * - مش بنخزن IP ولا User-Agent: بنعمل منهم بصمة يومية متشفّرة (SHA-256 + سر الموقع + التاريخ)،
 *   فنفس الزائر بيتحسب مرة في اليوم، ومينفعش نتتبعه من يوم لليوم ولا نعرف هو مين.
 * - زيارات الأدمن والبوتات مش بتتحسب.
 */
export const dynamic = "force-dynamic";

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|headless|lighthouse|vercel|monitor/i;
const EVENTS = new Set(["pageview", "play", "clip_view", "clip_share", "clip_download", "share", "save_offline", "install", "push_subscribe", "search", "follow_ig", "follow_wa", "heat"]);
const HEAT_BUCKETS = 50;
const isRecId = (s: string) => /^[A-Za-z0-9_.:-]{1,120}$/.test(s);

async function sha(text: string): Promise<string> {
  const buf = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return Array.from(buf.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}
const SALT = () => process.env.STATS_SALT ?? process.env.ADMIN_PASSWORD ?? "yd";
/** الزائر: رقم المتصفح العشوائي متشفّر. ولو مش موجود (صفحة قديمة أو تخزين مقفول): بصمة يومية من الـ IP ونوع المتصفح، والـ IP مش بيتخزن */
const visitorHash = (day: string, ip: string, ua: string) => sha(`${day}|${ip}|${ua}|${SALT()}`);
const isId = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_-]{16,32}$/.test(s);
const isPid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{24}$/.test(s);

const clean = (s: unknown, max = 200) => (typeof s === "string" ? s.slice(0, max) : "");

function refHost(ref: string, host: string): string | null {
  if (!ref) return null;
  if (ref === "direct") return "direct";
  // رابط متعلّم (?src=instagram): بيتخزن زي ما هو، بحروف وأرقام بس
  if (ref.startsWith("src:")) {
    const v = ref.slice(4).toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);
    return v ? `src:${v}` : null;
  }
  try {
    const h = new URL(ref).hostname.replace(/^www\./, "").replace(/^(m|l|lm)\./, "");
    if (!h || h === host.replace(/^www\./, "")) return null;
    return h;
  } catch {
    return null;
  }
}

/**
 * الخطة المجانية في Upstash ليها حد شهري لعدد الأوامر، فبنكتب الحاجات اللي مش بتتغير كل مرة (أسماء الصفحات والتلاوات،
 * ومدة بقاء المفاتيح) مرة كل كام طلب بس. الأرقام نفسها بتتعدّ كلها زي ما هي.
 */
const TITLE_EVERY = 10;
const EXPIRE_EVERY = 30;
const sometimes = (n: number) => Math.random() * n < 1;

export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  if (!statsEnabled()) return done;
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT.test(ua) || req.cookies.get(ADMIN_COOKIE)) return done;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return done;
  }
  // دفعة أحداث من المتصفح ({ events: [...] })، أو حدث واحد (الشكل القديم، لو فيه صفحة متخزنة عند زائر)
  const list = (Array.isArray((body as { events?: unknown })?.events) ? (body as { events: unknown[] }).events : [body]).slice(0, 50);

  const day = dayKey();
  const ip = clientIp(req.headers);
  const raw = body as { v?: unknown; p?: unknown };
  const vid = isId(raw?.v) ? await sha(`v|${raw.v}|${SALT()}`) : await visitorHash(day, ip, ua);
  // الشخص: الأجهزة المربوطة ببعض (المزامنة) بتتعدّ واحد، وغير كده الشخص = المتصفح
  const person = isPid(raw?.p) ? await sha(`p|${raw.p}|${SALT()}`) : vid;
  const country = clientCountry(req.headers);
  const host = req.headers.get("host") ?? "";
  const cmds: Cmd[] = [];
  const touched = new Set<string>();
  const add = (key: string, ...cmd: (string | number)[]) => {
    cmds.push([cmd[0], key, ...cmd.slice(1)]);
    touched.add(key);
  };

  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const b = raw as Record<string, unknown>;
    const type = clean(b.type, 30);
    if (!EVENTS.has(type)) continue;
    const path = clean(b.path, 300);
    if (!path.startsWith("/") || path.startsWith("/admin") || path.startsWith("/api")) continue;
    const id = clean(b.id, 120);
    const title = clean(b.title, 160);

    if (type === "pageview") {
      add(K.pv(day), "INCR");
      add(K.pages(day), "ZINCRBY", 1, path);
      const pageTitle = clean(b.pageTitle, 160);
      if (pageTitle && sometimes(TITLE_EVERY)) cmds.push(["HSET", K.titles, `p:${path}`, pageTitle]);
      const ref = refHost(clean(b.ref, 300), host);
      // الجهاز واللغة والبلد والمصدر بيتعدّوا مرة واحدة في الزيارة (أول صفحة)، مش مع كل صفحة:
      // النسب نفسها، وأوامر أقل بكتير على Redis
      if (b.land === 1) {
        const w = Number(b.w) || 0;
        add(K.dev(day), "HINCRBY", w && w < 768 ? "mobile" : w && w < 1280 ? "tablet" : "desktop", 1);
        add(K.lang(day), "HINCRBY", clean(b.lang, 5) === "en" ? "en" : "ar", 1);
        if (country) add(K.ctry(day), "ZINCRBY", 1, country.slice(0, 2).toUpperCase());
        if (ref) add(K.ref(day), "ZINCRBY", 1, ref);
        add(K.land(day), "ZINCRBY", 1, path);
        if (ref) add(K.refVisits(day), "ZINCRBY", 1, ref);
      }
    } else if (type === "heat") {
      // الأكتر سماعًا: كل حتة اتسمعت +١ (ومش بتتحسب في أحداث اللوحة)
      if (!id || !isRecId(id) || !Array.isArray(b.b)) continue;
      const parts = [...new Set((b.b as unknown[]).filter((n): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < HEAT_BUCKETS))];
      for (const n of parts) add(K.heat(id), "HINCRBY", String(n), 1);
      if (b.s === 1 && parts.length) add(K.heat(id), "HINCRBY", "n", 1);
    } else {
      add(K.ev(day), "HINCRBY", type, 1);
      if (type === "play" && id) {
        add(K.plays(day), "ZINCRBY", 1, id);
        // مصدر الزيارة اللي التشغيل حصل فيها
        const src = refHost(clean(b.src, 300), host);
        if (src) add(K.refPlays(day), "ZINCRBY", 1, src);
        if (title && sometimes(TITLE_EVERY)) cmds.push(["HSET", K.titles, `r:${id}`, title]);
      }
      if (type === "push_subscribe") add(K.subPages(day), "ZINCRBY", 1, path);
      if (type === "clip_view" && id) {
        add(K.clips(day), "ZINCRBY", 1, id);
        if (title && sometimes(TITLE_EVERY)) cmds.push(["HSET", K.titles, `c:${id}`, title]);
      }
    }
  }
  if (!cmds.length) return done;

  // أي نشاط = الزائر موجود ومتواجد دلوقتي
  add(K.uv(day), "PFADD", vid);
  add(K.pp(day), "PFADD", person);
  cmds.push(["ZADD", K.live, Date.now(), vid]);
  // مدة بقاء مفاتيح اليوم: مش لازم مع كل طلب. طلب من كل ~٣٠ بيجددها، فاليوم اللي فيه زيارات بياخدها في دقايق
  if (sometimes(EXPIRE_EVERY)) {
    for (const key of touched) cmds.push(["EXPIRE", key, DAY_TTL]);
    // واللي مشيوا من «متواجدين دلوقتي» بيتشالوا حتى لو محدش فتح اللوحة
    cmds.push(["ZREMRANGEBYSCORE", K.live, 0, Date.now() - 10 * 60_000]);
  }

  try {
    await pipeline(cmds);
  } catch {
    /* لو Redis وقع، الموقع يكمّل عادي */
  }
  return done;
}
