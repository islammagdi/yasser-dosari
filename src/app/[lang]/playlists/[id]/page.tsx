import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { PlaylistDetail } from "@/components/PlaylistDetail";

type Params = LangParams & { id: string };

// القايمة محفوظة على جهاز الزائر، فالصفحة نفسها فاضية على السيرفر وبتتملي في المتصفح.
// بتتبني مرة واحدة لكل رابط وتتخزّن، عشان متاخدش CPU من السيرفر كل زيارة.
export const dynamic = "force-static";
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

export function generateMetadata({ params }: { params: Params }): Metadata {
  return pageMeta(params, `/playlists/${params.id}`, { title: "قوائم التشغيل", robots: { index: false, follow: false } });
}

export default function PlaylistPage({ params }: { params: Params }) {
  return <PlaylistDetail id={params.id} />;
}
