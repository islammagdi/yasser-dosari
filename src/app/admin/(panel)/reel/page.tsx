import { recordings } from "@/lib/api";
import { CATEGORIES, CATEGORY_COVERS } from "@/lib/categories";
import { hijriDateLabel, recTitle } from "@/lib/labels";
import { surahName } from "@/lib/quran";
import { surahsMentioned } from "@/lib/surahIndex";
import { PageHeader } from "../../ui";
import { ReelMaker, type ReelSource } from "./ReelMaker";

export const metadata = { title: "اعمل ريل" };

/**
 * أداة «اعمل ريل»: تختار تلاوة وجزء منها (ولو عايز آيات بتوقيتها)، وهي بتطلّع فيديو طولي لإنستجرام
 * بنفس شكل الموقع. الفيديو بيتعمل في المتصفح نفسه، فمفيش أي ضغط على السيرفر.
 */
export default async function ReelPage() {
  // من غير كاش: التلاوة اللي لسه رافعها تظهر هنا على طول
  const lists = await Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug }).catch(() => [])));
  const sources: ReelSource[] = lists
    .flat()
    .filter((r) => r.audioUrl && !r.youtubeId)
    .map((r) => {
      const surahs = surahsMentioned(r);
      const date = r.hijriYear ? hijriDateLabel(r.hijriDay, r.hijriMonth, r.hijriYear) : "";
      const sub = [surahs[0] ? `سورة ${surahName(surahs[0])}` : "", date].filter(Boolean).join(" · ");
      return {
        id: r.id,
        category: r.category,
        title: r.prayerLabel || recTitle(r, "ar"),
        sub,
        audio: r.audioUrl,
        cover: r.imageUrl || CATEGORY_COVERS[r.category] || null,
        surahs,
        added: r.addedAt || r.date || "",
      };
    })
    .sort((a, b) => b.added.localeCompare(a.added));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="اعمل ريل"
        sub="اختار تلاوة وحدد جزء منها، ولو عايز ضيف آيات بتوقيتها. الفيديو بيتعمل هنا في المتصفح وبيتحمّل جاهز لإنستجرام. خلّي الصفحة مفتوحة وقدامك لحد ما يخلص."
      />
      <ReelMaker sources={sources} />
    </div>
  );
}
