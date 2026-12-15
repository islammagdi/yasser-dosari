import { recordings } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import type { Recording } from "@/types";
import { K, lastDays, pipeline, statsEnabled } from "./redis";

/**
 * أكتر التلاوات اللي اتسمعت في آخر ٧ أيام (من إحصائيات التشغيل)، للرئيسية يوم الخميس.
 * التلاوات اللي اتشالت من الموقع بتتساب.
 */
export async function topWeek(n = 5): Promise<{ recording: Recording; plays: number }[]> {
  if (!statsEnabled()) return [];
  const days = lastDays(7);
  const res = await pipeline(days.map((d) => ["ZRANGE", K.plays(d), 0, 49, "REV", "WITHSCORES"]));
  const count = new Map<string, number>();
  for (const r of res) {
    const arr = Array.isArray(r) ? (r as string[]) : [];
    for (let i = 0; i + 1 < arr.length; i += 2) count.set(arr[i], (count.get(arr[i]) ?? 0) + Number(arr[i + 1]));
  }
  if (!count.size) return [];
  const all = (await Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug }).catch(() => [])))).flat();
  const byId = new Map(all.map((r) => [r.id, r]));
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .flatMap(([id, plays]) => (byId.has(id) ? [{ recording: byId.get(id)!, plays }] : []))
    .slice(0, n);
}
