import { getJson, r2Enabled } from "@/lib/admin/r2";

/**
 * «مقتطفات»: مقاطع قصيرة بتترفع من لوحة التحكم على R2 (clips/)، وبياناتها في clips.json.
 */
export interface Clip {
  id: string;
  title: string;
  description?: string;
  videoKey: string;
  posterKey?: string;
  /** التسجيل الكامل اللي المقطع مقتطع منه (تلاوة أو درس أو خطبة) */
  recordingId?: string;
  /** التصنيف اللي بيظهر كبادج فوق العنوان (الأدمن بيكتبه)، والضغط عليه بيفلتر المقتطفات */
  tag?: string;
  createdAt: string;
  hidden?: boolean;
}

export const CLIPS_KEY = "clips.json";
export const CLIPS_TAG = "clips";

const AUDIO_BASE = (process.env.AUDIO_BASE_URL ?? "").replace(/\/$/, "");

/** كل المقاطع (للأدمن): الأحدث الأول */
export async function loadAllClips(): Promise<Clip[]> {
  if (!r2Enabled()) return [];
  try {
    const list = (await getJson<Clip[]>(CLIPS_KEY, [CLIPS_TAG])) ?? [];
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

/** المقاطع الظاهرة بس (للموقع) */
export async function loadClips(): Promise<Clip[]> {
  return (await loadAllClips()).filter((c) => !c.hidden);
}

export const clipFileUrl = (key?: string) => (key && AUDIO_BASE ? `${AUDIO_BASE}/${key}` : undefined);

/** كل التصنيفات المستخدمة (من غير تكرار)، الأكتر استخدامًا الأول */
export function clipTags(clips: Pick<Clip, "tag">[]): string[] {
  const count = new Map<string, number>();
  for (const c of clips) if (c.tag) count.set(c.tag, (count.get(c.tag) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ar")).map(([t]) => t);
}
