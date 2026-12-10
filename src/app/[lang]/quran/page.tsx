import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { QuranIndex } from "@/components/QuranIndex";
import { surahIndex } from "@/lib/api/quranText";

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  return pageMeta(params, "/quran", { title: "القرآن الكريم", description: "اقرأ القرآن الكريم بالرسم العثماني، سورة سورة." });
}

export const revalidate = 2592000;

export default async function QuranPage() {
  const surahs = await surahIndex();
  return (
    <>
      <div aria-hidden className="pattern-stars page-pattern" />
      <QuranIndex surahs={surahs} />
    </>
  );
}