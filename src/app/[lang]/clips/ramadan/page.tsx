import type { Metadata } from "next";
import { clipFileUrl, loadClips } from "@/lib/clips";
import { listRecordings } from "@/lib/cachedData";
import { nightPartLabel, IMAMATE_PRAYER_LABELS } from "@/lib/imamate";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";
import { RamadanClips, type RamadanClip } from "@/components/RamadanClips";

export const revalidate = 600;

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  const { t } = pageL(params);
  return pageMeta(params, "/clips/ramadan", {
    title: t("مقاطع رمضان"),
    description: t("لحظات قصيرة من ليالي الشيخ ياسر الدوسري في رمضان، جاهزة لحالة واتساب وستوري إنستجرام."),
  });
}

/** مقاطع رمضان: المقتطفات اللي اتقصّت من تسجيلات التراويح والتهجد، متجمعة بالليلة */
export default async function RamadanClipsPage(props: { params: Promise<LangParams> }) {
  const params = await props.params;
  const { t } = pageL(params);
  const [clips, taraweeh] = await Promise.all([loadClips(), listRecordings({ category: "taraweeh" })]);
  const recs = new Map(taraweeh.filter((r) => r.hijriYear && r.night).map((r) => [r.id, r]));
  const list: RamadanClip[] = clips.flatMap((c) => {
    const r = c.recordingId ? recs.get(c.recordingId) : undefined;
    if (!r) return [];
    const where = r.nightPrayer
      ? `${t(IMAMATE_PRAYER_LABELS[r.nightPrayer])}${r.nightPart ? ` · ${t(nightPartLabel(r.nightPrayer, r.nightPart, r.night))}` : ""}`
      : "";
    return [{ id: c.id, title: c.title, tag: c.tag, poster: clipFileUrl(c.posterKey), year: r.hijriYear!, night: r.night!, where, createdAt: c.createdAt }];
  });
  // الأحدث الأول
  list.sort((a, b) => b.year - a.year || b.night - a.night || b.createdAt.localeCompare(a.createdAt));
  return <RamadanClips clips={list} />;
}
