import { NextResponse, type NextRequest } from "next/server";
import { K, pipeline, statsEnabled } from "@/lib/stats/redis";

export const dynamic = "force-dynamic";

const BUCKETS = 50;

/**
 * «الأكتر سماعًا» لتلاوة: { n: عدد مرات الاستماع، b: ٥٠ رقم من ٠ لـ ١ (١ = أكتر حتة اتسمعت) }.
 * بيتخزن ساعة في الكاش، فطلب واحد بس في الساعة لكل تلاوة بيوصل لـ Redis.
 */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const empty = NextResponse.json({ n: 0, b: [] }, { headers: { "Cache-Control": "public, max-age=600, s-maxage=600" } });
  if (!statsEnabled() || !/^[A-Za-z0-9_.:-]{1,120}$/.test(id)) return empty;
  let raw: unknown;
  try {
    [raw] = await pipeline([["HGETALL", K.heat(id)]]);
  } catch {
    return empty;
  }
  // HGETALL بيرجع [field, value, field, value, …]
  const arr = Array.isArray(raw) ? (raw as string[]) : [];
  const counts = new Array<number>(BUCKETS).fill(0);
  let n = 0;
  for (let i = 0; i + 1 < arr.length; i += 2) {
    const v = Number(arr[i + 1]) || 0;
    if (arr[i] === "n") n = v;
    else {
      const k = Number(arr[i]);
      if (Number.isInteger(k) && k >= 0 && k < BUCKETS) counts[k] = v;
    }
  }
  const top = Math.max(...counts);
  const b = top ? counts.map((c) => Math.round((c / top) * 100) / 100) : [];
  return NextResponse.json({ n, b }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600" } });
}
