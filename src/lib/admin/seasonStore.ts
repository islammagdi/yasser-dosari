import type { SeasonMode } from "@/lib/season";
import { SEASON_MODES } from "@/lib/season";
import { getJson, putJson } from "./r2";

/** اختيار «وضع رمضان» من لوحة التحكم، محفوظ على R2 */
const KEY = "admin/season.json";
export const SEASON_TAG = "season";

export async function loadSeasonMode(): Promise<SeasonMode> {
  try {
    const doc = await getJson<{ mode?: SeasonMode }>(KEY, [SEASON_TAG]);
    return doc?.mode && SEASON_MODES.includes(doc.mode) ? doc.mode : "auto";
  } catch (err) {
    console.warn("season mode: unavailable", err);
    return "auto";
  }
}

export async function saveSeasonMode(mode: SeasonMode): Promise<void> {
  await putJson(KEY, { mode, updatedAt: new Date().toISOString() });
}
