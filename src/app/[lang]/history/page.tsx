import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { HistoryView } from "@/components/HistoryView";
import { clipFileUrl, loadClips } from "@/lib/clips";

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  return pageMeta(params, "/history", { title: "السجل", robots: { index: false, follow: true } });
}

export default async function HistoryPage() {
  // السجل محفوظ في المتصفح: التلاوات متخزنة بنفسها هناك، والمقتطفات ids بس، فبنبعت بيانات المقاطع
  const clips = (await loadClips()).map((c) => ({ id: c.id, title: c.title, poster: clipFileUrl(c.posterKey) }));
  return (
    <>
      <div aria-hidden className="pattern-stars page-pattern" />
      <HistoryView clips={clips} />
    </>
  );
}
