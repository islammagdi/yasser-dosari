import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { LibraryView } from "@/components/LibraryView";

// حاجات الزائر نفسه ومحفوظة على جهازه، فالصفحة ملهاش لازمة في جوجل
export function generateMetadata({ params }: { params: LangParams }): Metadata {
  return pageMeta(params, "/library", { title: "مكتبتي", robots: { index: false, follow: true } });
}

export default function LibraryPage() {
  return <LibraryView />;
}
