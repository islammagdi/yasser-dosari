import { NextResponse } from "next/server";
import { pipeline, statsEnabled } from "@/lib/stats/redis";

/**
 * عدد اللي بيسمعوا الإذاعة دلوقتي.
 * كل مستمع بيبعت إشارة كل ٣ دقايق وهو شغّال (POST)، ولما يقف بيبعت stop.
 * كله في sorted set واحد: العضو "<رقم عشوائي للمتصفح>:<القناة>" والسكور وقت آخر إشارة.
 * اللي معداش عليه إشارة من ٧ دقايق بيتشال لوحده وقت القراية.
 */
export const dynamic = "force-dynamic";

const KEY = "radio:live";
const STALE_MS = 7 * 60_000;
const CHANNELS = ["all", "fard", "fajr", "taraweeh", "last10", "rare", "mushaf"] as const;
const validId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{8,32}$/.test(v);
const validCh = (v: unknown): v is string => typeof v === "string" && (CHANNELS as readonly string[]).includes(v);

export async function POST(req: Request) {
  if (!statsEnabled()) return NextResponse.json({ ok: false });
  const text = await req.text();
  if (text.length > 300) return NextResponse.json({ error: "too large" }, { status: 413 });
  let body: { id?: unknown; channel?: unknown; prev?: unknown; stop?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  if (!validId(body.id) || !validCh(body.channel)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const me = `${body.id}:${body.channel}`;
  const cmds: (string | number)[][] = [];
  // غيّر القناة: يتشال من القديمة
  if (validCh(body.prev) && body.prev !== body.channel) cmds.push(["ZREM", KEY, `${body.id}:${body.prev}`]);
  if (body.stop === true) cmds.push(["ZREM", KEY, me]);
  else cmds.push(["ZADD", KEY, Date.now(), me], ["EXPIRE", KEY, 3600]);
  await pipeline(cmds).catch(() => null);
  return NextResponse.json({ ok: true });
}

export async function GET() {
  const counts: Record<string, number> = {};
  let total = 0;
  if (statsEnabled()) {
    try {
      const [, members] = await pipeline([
        ["ZREMRANGEBYSCORE", KEY, 0, Date.now() - STALE_MS],
        ["ZRANGE", KEY, 0, -1],
      ]);
      for (const m of (members as string[] | null) ?? []) {
        const ch = m.slice(m.lastIndexOf(":") + 1);
        counts[ch] = (counts[ch] ?? 0) + 1;
        total++;
      }
    } catch {
      /* العدد مش متاح: الصفحة بتخفيه */
    }
  }
  // نفس الرقم لكل اللي بيفتحوا التاب في نفس النص دقيقة: طلب واحد بس للـ Redis
  return NextResponse.json({ total, counts }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" } });
}
