import type { Metadata } from "next";
import { pageMeta, type LangParams } from "@/lib/i18n/server";
import { makeL } from "@/lib/i18n";
import { recordings } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import { decodeShare } from "@/lib/playlistShare.server";
import { PlaylistDetail } from "@/components/PlaylistDetail";
import { isLang } from "@/lib/i18n/config";
import type { Recording } from "@/types";

type Params = LangParams & { data: string };

// كل لينك مشاركة بيتبني مرة واحدة ويتخزن (بيتجدد كل يوم عشان أي تعديل في التلاوات)
export const dynamic = "force-static";
export const dynamicParams = true;
export const revalidate = 86400;
export function generateStaticParams() {
  return [];
}

async function load(code: string) {
  const shared = decodeShare(code);
  if (!shared) return null;
  const all = (await Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug })))).flat();
  const byId = new Map(all.map((r) => [r.id, r]));
  const items = shared.i.map((id) => byId.get(id)).filter((r): r is Recording => !!r);
  return { ...shared, items };
}

export async function generateMetadata(props: { params: Promise<Params> }): Promise<Metadata> {
  const params = await props.params;
  const lang = isLang(params.lang) ? params.lang : "ar";
  const { t, recitationsLabel } = makeL(lang);
  const s = decodeShare(params.data);
  const title = s?.n ?? t("قوائم التشغيل");
  const description = s
    ? t("قائمة تشغيل من تلاوات الشيخ ياسر الدوسري: {count}.", { count: recitationsLabel(s.i.length) })
    : undefined;
  return {
    ...pageMeta(params, `/playlists/s/${params.data}`, { robots: { index: false, follow: false } }),
    title,
    description,
    openGraph: { title, description },
  };
}

export default async function SharedPlaylistPage(props: { params: Promise<Params> }) {
  const params = await props.params;
  const s = await load(params.data);
  const { t } = makeL(isLang(params.lang) ? params.lang : "ar");
  if (!s)
    return (
      <div className="flex flex-col items-start gap-4 py-12">
        <h1 className="font-display text-3xl font-bold">{t("الرابط غير صالح")}</h1>
        <p className="text-muted">{t("ربما نُسخ الرابط ناقصًا. اطلب من صاحب القائمة إرساله مرة أخرى.")}</p>
      </div>
    );
  return <PlaylistDetail shared={{ name: s.n, key: s.k, items: s.items }} />;
}
