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

export async function generateMetadata(props: { params: Promise<Params> }): Promise<Metadata> {
  const params = await props.params;
  return pageMeta(params, `/playlists/${params.id}`, { title: "قوائم التشغيل", robots: { index: false, follow: false } });
}

export default async function PlaylistPage(props: { params: Promise<Params> }) {
  const params = await props.params;
  return <PlaylistDetail id={params.id} />;
}
