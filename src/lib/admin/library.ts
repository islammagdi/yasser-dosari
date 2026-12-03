import type { Category } from "@/types";
import { CATEGORIES, LECTURE_TYPE_LABELS, PRAYER_LABELS } from "@/lib/categories";
import { fetchYoutubeMushaf } from "@/lib/api/youtube";
import { surahsMentioned } from "@/lib/surahIndex";
import { toArabicDigits } from "@/lib/format";
import { fromEntry, loadCatalog, type CatalogEntry } from "./catalog";
import { adminManifest } from "./manifest";

/**
 * ملخص مكتبة التلاوات للوحة: كام تسجيل في كل قسم وتقسيمه، والحاجات الناقصة (تصنيف، صوت، غلاف، سور).
 */

export interface LibraryGroup {
  slug: Category;
  label: string;
  count: number;
  /** تقسيم القسم: الفروض حسب الصلاة، والتراويح حسب السنة، والخطب حسب النوع */
  parts: { label: string; count: number }[];
  partsTitle?: string;
}

export interface LibrarySummary {
  total: number;
  groups: LibraryGroup[];
  /** نزلت من يوتيوب ولسه ملهاش قسم */
  pending: number;
  /** ظاهرة على الموقع بس لسه ملهاش ملف صوت */
  videoOnly: number;
  noCover: number;
  /** فروض وتراويح ونادرة مش مربوطة بأي سورة */
  noSurah: number;
  hidden: number;
}

/** الخطب والدروس مش متوقع إنها تبقى مربوطة بسورة */
const NEEDS_SURAH = new Set<Category>(["fard", "taraweeh", "rare"]);
const AUDIO_BASE = (process.env.AUDIO_BASE_URL ?? "").replace(/\/$/, "");

async function load() {
  const [catalog, manifest, mushaf] = await Promise.all([loadCatalog(), adminManifest(), fetchYoutubeMushaf().catch(() => [])]);
  return { items: catalog?.items ?? {}, manifest, mushaf };
}

/** فيديوهات المصحف (المركز السعودي) ليها مكانها في قسم المصحف، فمش محتاجة تصنيف */
function pendingOf(items: Record<string, CatalogEntry>, manifest: Record<string, unknown>, mushafIds: Set<string>): number {
  return Object.keys(manifest).filter((id) => !items[id] && !mushafIds.has(id)).length;
}
const mushafIdsOf = (mushaf: { id: string }[]) => new Set(mushaf.map((r) => r.id.replace(/^yt-mushaf-/, "")));

/** عدد التسجيلات اللي مستنية تصنيف (للشارة اللي جنب «التسجيلات» في القايمة) */
export async function countPending(): Promise<number> {
  try {
    const { items, manifest, mushaf } = await load();
    return pendingOf(items, manifest, mushafIdsOf(mushaf));
  } catch {
    return 0;
  }
}

/** بيعدّ القيم ويرتبها من الأكبر، والباقي بعد max بيتجمع في «باقي …» */
function tally(values: string[], max = 6, rest = "الباقي"): { label: string; count: number }[] {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  const sorted = [...m.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
  if (sorted.length <= max) return sorted;
  const extra = sorted.slice(max - 1).reduce((a, b) => a + b.count, 0);
  return [...sorted.slice(0, max - 1), { label: rest, count: extra }];
}

export async function loadLibrary(): Promise<LibrarySummary> {
  const { items, manifest, mushaf } = await load();
  const entries = Object.entries(items);
  const visible = entries.filter(([, e]) => !e.hidden);

  const coverOf = (id: string, e: CatalogEntry) => (id.startsWith("custom-") ? Boolean(manifest[id]?.image && AUDIO_BASE) : Boolean(e.imageUrl));

  const groups: LibraryGroup[] = CATEGORIES.map((c) => {
    const list = visible.filter(([, e]) => e.category === c.slug).map(([, e]) => e);
    let parts: LibraryGroup["parts"] = [];
    let partsTitle: string | undefined;
    if (c.slug === "fard") {
      partsTitle = "حسب الصلاة";
      const order = Object.keys(PRAYER_LABELS);
      parts = tally(list.map((e) => (e.prayer ? PRAYER_LABELS[e.prayer] : "أكتر من صلاة أو غير محدد")), 8).sort(
        (a, b) => (order.indexOf(keyOf(a.label)) + 1 || 99) - (order.indexOf(keyOf(b.label)) + 1 || 99),
      );
    } else if (c.slug === "taraweeh" || c.slug === "rare") {
      partsTitle = "حسب السنة";
      parts = tally(list.map((e) => (e.hijriYear ? `${toArabicDigits(e.hijriYear)} هـ` : "من غير سنة")), 6, "سنين أقدم");
    } else if (c.slug === "lectures") {
      partsTitle = "حسب النوع";
      parts = tally(list.map((e) => (e.lectureType ? LECTURE_TYPE_LABELS[e.lectureType] : "غير محدد")));
    }
    // المصحف بييجي من بلاي ليست المركز السعودي، مش من الكتالوج
    const count = c.slug === "mushaf" ? list.length + mushaf.length : list.length;
    return { slug: c.slug, label: c.title, count, parts, partsTitle };
  });

  let videoOnly = 0;
  for (const [id, e] of visible) if (!id.startsWith("custom-") && !manifest[id]) videoOnly++;
  for (const r of mushaf) if (r.youtubeId && !manifest[r.youtubeId]) videoOnly++;

  return {
    total: groups.reduce((a, g) => a + g.count, 0),
    groups,
    pending: pendingOf(items, manifest, mushafIdsOf(mushaf)),
    videoOnly,
    noCover: visible.filter(([id, e]) => !coverOf(id, e)).length,
    noSurah: visible.filter(([id, e]) => NEEDS_SURAH.has(e.category) && surahsMentioned(fromEntry(id, e)).length === 0).length,
    hidden: entries.length - visible.length,
  };
}

function keyOf(label: string): string {
  return Object.entries(PRAYER_LABELS).find(([, l]) => l === label)?.[0] ?? label;
}
