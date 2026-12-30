import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { NewView } from "@/components/NewView";
import { recordings } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import { newestAdded } from "@/lib/sort";

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  return pageMeta(params, "/new", { title: "أُضيف حديثًا" });
}

/** «أُضيف حديثًا» كاملة: آخر التلاوات اللي نزلت على الموقع من كل الأقسام، الأحدث الأول */
export default async function NewPage() {
  const all = (await Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug })))).flat();
  const items = newestAdded(all.filter((r) => r.addedAt)).slice(0, 60);
  return (
    <>
      <div aria-hidden className="pattern-stars page-pattern" />
      <NewView items={items} />
    </>
  );
}
