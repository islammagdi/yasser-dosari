import type { Metadata } from "next";
import { ClipsFeed, type FeedClip } from "@/components/ClipsFeed";
import { recordings } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import { clipFileUrl, clipTags, loadClips } from "@/lib/clips";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";

const DEFAULT_DESC = "مقاطع قصيرة من تلاوات الشيخ ياسر الدوسري وخطبه ودروسه.";

/**
 * لما حد يشارك رابط مقطع (/clips?c=...)، المعاينة في واتساب وغيره بتظهر صورة المقطع وعنوانه
 * بدل صورة الموقع العادية.
 */
export async function generateMetadata(
  props: { params: Promise<LangParams>; searchParams: Promise<{ c?: string; tag?: string; ramadan?: string; fav?: string; from?: string }> }
): Promise<Metadata> {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const clip = searchParams.c ? (await loadClips()).find((c) => c.id === searchParams.c) : undefined;
  if (!clip) {
    const { t } = pageL(params);
    return { ...pageMeta(params, "/clips", { description: DEFAULT_DESC }), title: { absolute: t("مقاطع قصيرة للشيخ ياسر الدوسري | مقتطفات من صلوات الحرم") } };
  }
  const { t } = pageL(params);
  const poster = clipFileUrl(clip.posterKey);
  const video = clipFileUrl(clip.videoKey);
  const description = clip.description || t("مقتطف للشيخ ياسر الدوسري: {x}", { x: clip.title });
  return {
    ...pageMeta(params, `/clips?c=${clip.id}`, {}),
    title: clip.title,
    description,
    openGraph: {
      type: "video.other",
      title: clip.title,
      description,
      url: `/clips?c=${clip.id}`,
      ...(poster && { images: [{ url: poster, width: 720, height: 1280, alt: clip.title }] }),
      ...(video && { videos: [{ url: video, type: "video/mp4" }] }),
    },
    twitter: { card: poster ? "summary_large_image" : "summary", title: clip.title, description, ...(poster && { images: [poster] }) },
  };
}

// مع كل زيارة: المقاطع الجديدة بتظهر علطول
export const dynamic = "force-dynamic";

export default async function ClipsPage(
  props: { params: Promise<LangParams>; searchParams: Promise<{ c?: string; tag?: string; ramadan?: string; fav?: string; from?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const l = pageL(params);
  const visible = await loadClips();
  // ?tag=…: الضغط على تصنيف المقطع بيعرض المقاطع اللي ليها نفس التصنيف بس.
  // لو التصنيف مش موجود (اتمسح أو الرابط غلط) بنعرض كل المقاطع عادي
  const wanted = searchParams.tag?.trim();
  const tagged = wanted ? visible.filter((c) => c.tag === wanted) : [];
  let tag = tagged.length ? wanted : undefined;
  let clips = tag ? tagged : visible;

  // ?ramadan=1448: جاي من مقاطع رمضان، فالريل بيكمّل في مقاطع ليالي رمضان السنة دي بس
  // (المقطع المربوط بتسجيل تراويح سنته الهجرية دي وفيه رقم الليلة)
  const season = Number(searchParams.ramadan);
  if (!tag && Number.isInteger(season) && season > 1400) {
    const nights = new Set(
      (await recordings.list({ category: "taraweeh" })).filter((r) => r.hijriYear === season && r.night).map((r) => r.id),
    );
    const inSeason = visible.filter((c) => c.recordingId && nights.has(c.recordingId));
    if (inSeason.length) {
      clips = inSeason;
      tag = l.t("رمضان {y}", { y: l.toArabicDigits(season) });
    }
  }

  // التسجيل الكامل لكل مقطع (أي قسم)، عشان زرار «اسمعه كامل»
  const linked = new Set(clips.flatMap((c) => (c.recordingId ? [c.recordingId] : [])));
  const all = linked.size ? (await Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug })))).flat() : [];
  const byId = new Map(all.filter((r) => linked.has(r.id)).map((r) => [r.id, r]));

  const feed: FeedClip[] = clips.flatMap((c) => {
    const video = clipFileUrl(c.videoKey);
    if (!video) return [];
    const rec = c.recordingId ? byId.get(c.recordingId) : undefined;
    return [
      {
        id: c.id,
        title: c.title,
        description: c.description,
        video,
        poster: clipFileUrl(c.posterKey),
        tag: c.tag,
        full: rec ? { href: `/${rec.category}/${rec.id}`, title: l.recTitle(rec) } : undefined,
      },
    ];
  });

  // الترتيب العشوائي بيتعمل في ClipsFeed مع كل فتحة للتاب.
  // الـ key بيتغيّر مع كل مرة السيرفر يعرض الصفحة (زي الرجوع من مقطع مشارك لـ /clips)، فالفيد بيتخلط من جديد
  // التصنيفات اللي فوق: «الكل» + أكتر ٣ مستخدمين (ولو المفتوح دلوقتي مش منهم بيتضاف)
  const top = clipTags(visible).slice(0, 3);
  const tags = tag && !top.includes(tag) ? [...top, tag] : top;
  return <ClipsFeed key={Date.now()} clips={feed} startId={searchParams.c} tag={tag} tags={tags} only={searchParams.fav === "1" ? "fav" : searchParams.from === "history" ? "history" : undefined} />;
}
