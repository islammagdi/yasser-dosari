import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { Suspense } from "react";
import { SearchView } from "@/components/SearchView";
import { SearchMobile, type BrowseTile, type SearchClip, type SearchSurah } from "@/components/SearchMobile";
import { CATEGORY_TONES } from "@/components/libraryTones";
import { recordings } from "@/lib/api";
import { surahIndex } from "@/lib/cachedData";
import { clipFileUrl, loadClips } from "@/lib/clips";

// عدد كل قسم في «تصفّح» بيتحدّث كل ساعة
export const revalidate = 3600;

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  return pageMeta(params, "/search", { title: "البحث", robots: { index: false, follow: true } });
}

export default async function SearchPage() {
  // الموبايل: كارت السورة (عدد صلواتها + المصحف المرتل)، والمقتطفات، وعدد كل قسم في «تصفّح»
  const [bySurah, clipList, counts] = await Promise.all([
    surahIndex().catch(() => new Map()),
    loadClips().catch(() => []),
    Promise.all((["fard", "taraweeh", "mushaf", "lectures", "rare"] as const).map((c) => recordings.list({ category: c }).then((l) => l.length).catch(() => 0))),
  ]);
  const surahs: SearchSurah[] = [];
  for (const [n, items] of bySurah as Map<number, import("@/types").Recording[]>) {
    const mushaf = items.filter((r) => r.category === "mushaf").sort((a, b) => Number(!!a.versionLabel) - Number(!!b.versionLabel))[0] ?? null;
    surahs.push({ n, prayers: items.filter((r) => r.category !== "mushaf").length, mushaf });
  }
  const clips: SearchClip[] = clipList.map((c) => ({ id: c.id, title: c.title, tag: c.tag, description: c.description, poster: clipFileUrl(c.posterKey) }));
  const [fard, taraweeh, mushaf, lectures, rare] = counts;
  const browse: BrowseTile[] = [
    { key: "fard", href: "/fard", label: "الفروض", count: fard, tone: CATEGORY_TONES.fard },
    { key: "taraweeh", href: "/taraweeh", label: "التراويح", count: taraweeh, tone: CATEGORY_TONES.taraweeh },
    { key: "mushaf", href: "/mushaf", label: "المصحف المرتل", count: mushaf, countLabel: "{n} سورة", tone: CATEGORY_TONES.mushaf },
    { key: "lectures", href: "/lectures", label: "الخطب والدروس", count: lectures, tone: CATEGORY_TONES.lectures },
    { key: "rare", href: "/rare", label: "النادرة", count: rare, tone: CATEGORY_TONES.rare },
    { key: "clips", href: "/clips", label: "المقتطفات", count: clips.length, tone: "from-[#3E2A5C] to-[#1D1230]" },
  ];

  return (
    <>
      <div className="-mx-4 -mt-6 md:hidden">
        <Suspense>
          <SearchMobile surahs={surahs} clips={clips} browse={browse} />
        </Suspense>
      </div>
      <div className="hidden md:block">
        <div aria-hidden className="pattern-stars page-pattern" />
        <Suspense>
          <SearchView />
        </Suspense>
      </div>
    </>
  );
}