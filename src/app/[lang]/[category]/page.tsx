import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KhatmaProgress } from "@/components/KhatmaProgress";
import { RecordingList } from "@/components/RecordingList";
import { WirdCard } from "@/components/WirdCard";
import { recordings } from "@/lib/api";
import { CATEGORIES, getCategory } from "@/lib/categories";
import { CategoryChips } from "@/components/CategoryChips";
import { FardBrowser } from "@/components/FardBrowser";
import { ListBrowser } from "@/components/rec/ListBrowser";
import { MushafBrowser } from "@/components/rec/MushafBrowser";
import { TaraweehBrowser } from "@/components/rec/TaraweehBrowser";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";

interface Props {
  params: Promise<{ category: string } & LangParams>;
}

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const c = getCategory(params.category);
  return c ? pageMeta(params, `/${c.slug}`, { title: c.title, description: c.description }) : {};
}

export default async function CategoryPage(props: Props) {
  const params = await props.params;
  const category = getCategory(params.category);
  if (!category) notFound();
  const { t } = pageL(params);
  const all = await recordings.list({ category: category.slug });
  // الفروض والتراويح كبار: بنبعت للمتصفح أحدث سنة بس، والباقي بيتجاب لما الزائر يفتح السنة
  const byYear = category.slug === "fard" || category.slug === "taraweeh";
  const years = byYear ? [...new Set(all.map((r) => r.hijriYear).filter((y): y is number => !!y))].sort((a, b) => b - a) : [];
  const yearCounts: Record<number, number> = {};
  for (const r of all) if (r.hijriYear) yearCounts[r.hijriYear] = (yearCounts[r.hijriYear] ?? 0) + 1;
  const items = byYear && years.length ? all.filter((r) => r.hijriYear === years[0]) : all;

  const list = (
    <RecordingList
      title={category.title}
      items={items}
      searchable
      yearTabs={category.slug === "fard" || category.slug === "taraweeh"}
      groupByMonth={category.slug === "fard"}
      numbered={category.slug === "taraweeh" || category.slug === "mushaf"}
      newest={category.slug === "taraweeh" || category.slug === "lectures" || category.slug === "rare"}
      typeFilter={category.slug === "lectures"}
      versionTabs={category.slug === "mushaf"}
      yearSource={byYear && years.length ? { category: category.slug, years } : undefined}
      extra={
        category.slug === "mushaf" ? (
          <>
            <WirdCard items={items} />
            <KhatmaProgress items={items} />
          </>
        ) : undefined
      }
    />
  );

  return (
    <>
      <div aria-hidden className="pattern-stars page-pattern" />
      <CategoryChips active={category.slug} />
      {/* الموبايل والتابلت: شكل التطبيق لكل قسم. الديسكتوب: القايمة زي ما هي */}
      <div className="xl:hidden">
        <h1 className="sr-only">{t(category.title)}</h1>
        {category.slug === "fard" ? (
          <FardBrowser items={items} years={years} yearCounts={yearCounts} />
        ) : category.slug === "taraweeh" ? (
          <TaraweehBrowser items={items} years={years} />
        ) : category.slug === "mushaf" ? (
          <MushafBrowser items={items} />
        ) : (
          <ListBrowser items={items} kind={category.slug} />
        )}
      </div>
      <div className="hidden xl:block">{list}</div>
    </>
  );
}
