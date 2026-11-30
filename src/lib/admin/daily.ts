import { backupBeforeSave } from "./backup";
import { getJson, putJson } from "./r2";

/**
 * تلاوة اليوم: مجموعة تلاوات مختارة من اللوحة، وكل يوم واحدة منها.
 * pinned = تلاوة مثبّتة على يوم معيّن (تاريخ ميلادي بتوقيت مكة)، وبتغلب على أي حاجة تانية.
 * periods = فترات (من يوم لحد يوم) ليها تلاواتها، وبتلف عليها بالدور. بتغلب على القائمة العامة.
 */
export interface DailyPeriodDoc {
  id: string;
  from: string;
  to: string;
  ids: string[];
}

export interface DailyDoc {
  pool: string[];
  pinned: Record<string, string>;
  periods?: DailyPeriodDoc[];
  updatedAt: string;
}

export type DailyData = Omit<DailyDoc, "updatedAt">;

const KEY = "admin/daily.json";
export const DAILY_TAG = "daily";

export async function loadDaily(): Promise<DailyDoc | null> {
  try {
    return await getJson<DailyDoc>(KEY, [DAILY_TAG]);
  } catch (err) {
    console.warn("daily: unavailable", err);
    return null;
  }
}

/** الملف بشكل كامل حتى لو فاضي (من غير updatedAt) */
export async function loadDailyData(): Promise<DailyData> {
  const doc = await loadDaily();
  return { pool: doc?.pool ?? [], pinned: doc?.pinned ?? {}, periods: doc?.periods ?? [] };
}

export async function saveDaily(doc: DailyData): Promise<void> {
  await backupBeforeSave("daily");
  await putJson(KEY, { ...doc, updatedAt: new Date().toISOString() });
}

export { pickForDate, dailyFor } from "@/lib/dailyPick";
