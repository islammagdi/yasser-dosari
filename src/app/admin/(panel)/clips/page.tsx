import { loadCatalog } from "@/lib/admin/catalog";
import { clipFileUrl, clipTags, loadAllClips } from "@/lib/clips";
import { loadStats } from "@/lib/stats/read";
import { PageHeader } from "../../ui";
import { ClipUploadButton } from "./ClipForms";
import { ClipsTable } from "./ClipsTable";

export const metadata = { title: "المقتطفات" };

export default async function AdminClipsPage() {
  const [clips, catalog, stats] = await Promise.all([loadAllClips(), loadCatalog(), loadStats(30).catch(() => null)]);
  // التسجيلات اللي ممكن نربط بيها المقطع (أي قسم): للبحث بالعنوان في الفورم
  const recordings = Object.entries(catalog?.items ?? {})
    .filter(([, e]) => !e.hidden)
    .map(([id, e]) => ({ id, title: e.title || e.prayerLabel || id }));
  const tags = clipTags(clips);
  // مشاهدات كل مقطع في آخر ٣٠ يوم (لو الإحصائيات شغالة)
  const views = stats ? new Map(stats.clips.map((c) => [c.key, c.count])) : null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="المقتطفات" sub="مقاطع قصيرة بتتقلّب زي الريلز. ارفع فيديو طولي، وصورته المصغّرة بتتعمل لوحدها. المشاهدات عن آخر ٣٠ يوم.">
        <ClipUploadButton recordings={recordings} tags={tags} />
      </PageHeader>
      <ClipsTable
        clips={clips.map((c) => ({ ...c, posterUrl: clipFileUrl(c.posterKey), videoUrl: clipFileUrl(c.videoKey), views: views ? views.get(c.id) ?? 0 : undefined }))}
        recordings={recordings}
        tags={tags}
      />
    </div>
  );
}
