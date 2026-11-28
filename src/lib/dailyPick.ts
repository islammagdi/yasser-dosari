/** تلاوة اليوم: نفس اليوم = نفس التلاوة عند كل الزوار، واليوم اللي بعده واحدة تانية */
export function pickForDate<T>(date: string, pool: T[]): T | undefined {
  if (pool.length === 0) return undefined;
  let h = 0;
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

/** فترة: من يوم لحد يوم (تاريخ ميلادي بتوقيت مكة)، وكل يوم واحدة من تلاواتها بالترتيب */
export interface DailyPeriod<T> {
  from: string;
  to: string;
  items: T[];
}

const dayNum = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

export type DailySource = "pinned" | "period" | "pool";

/**
 * مين تلاوة اليوم، بالأولوية دي:
 * ١) تلاوة مثبّتة على اليوم ده بالظبط
 * ٢) لو اليوم جوه فترة: تلاوات الفترة بالدور (أول يوم الأولى، تاني يوم التانية، ولما تخلص ترجع للأولى)
 * ٣) غير كده: واحدة من القائمة العامة
 */
export function dailyFor<T>(
  date: string,
  { pinned = {}, periods = [], pool = [] }: { pinned?: Record<string, T>; periods?: DailyPeriod<T>[]; pool?: T[] },
): { item: T; source: DailySource } | undefined {
  if (pinned[date]) return { item: pinned[date], source: "pinned" };
  const p = periods.find((x) => x.items.length > 0 && date >= x.from && date <= x.to);
  if (p) return { item: p.items[(dayNum(date) - dayNum(p.from)) % p.items.length], source: "period" };
  const item = pickForDate(date, pool);
  return item === undefined ? undefined : { item, source: "pool" };
}
