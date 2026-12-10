import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { QuranIndex } from "@/components/QuranIndex";
import { surahIndex } from "@/lib/api/quranText";
import { MushafIndexMobile } from "@/components/MushafIndexMobile";
import { recordings } from "@/lib/api";

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  return pageMeta(params, "/quran", { title: "القرآن الكريم", description: "اقرأ القرآن الكريم بالرسم العثماني، سورة سورة." });
}

export const revalidate = 2592000;

export default async function QuranPage() {
  // نسخ المصحف بصوت الشيخ: لزراير السماع جنب كل سورة وللورد في تاب المصحف على الموبايل
  const [surahs, mushaf] = await Promise.all([surahIndex(), recordings.list({ category: "mushaf" }).catch(() => [])]);
  return (
    <>
      <div className="-mx-4 -mt-6 md:hidden">
        <MushafIndexMobile surahs={surahs} items={mushaf} />
      </div>
      <div className="hidden md:block">
        <div aria-hidden className="pattern-stars page-pattern" />
        <QuranIndex surahs={surahs} />
      </div>
    </>
  );
}