import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { Recording } from "@/types";
import { AyahFollow } from "@/components/AyahFollow";
import { TextOrCover } from "@/components/TextOrCover";
import { RecordingDetail } from "@/components/RecordingDetail";
import { RecordingHeroMobile } from "@/components/RecordingHeroMobile";
import { RecordingCover } from "@/components/RecordingCover";
import { PlayIcon } from "@/components/icons";
import { surahText, surahTimings, type AyahTiming, type SurahText } from "@/lib/api/quranText";
import { RecordingList } from "@/components/RecordingList";
import { recordings } from "@/lib/api";
import { listRecordings, surahIndex } from "@/lib/cachedData";
import { surahsMentioned } from "@/lib/surahIndex";
import Link from "@/lib/i18n/nav";
import { PRAYER_LABELS, PRAYER_LABELS_EN, getCategory, type CategoryInfo } from "@/lib/categories";
import { siteUrl } from "@/lib/site";
import { OG_SIZE, ogImagePath } from "@/lib/og/version";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";
import type { L } from "@/lib/i18n";

interface Props {
  params: Promise<{ category: string; id: string } & LangParams>;
}

/**
 * الصفحة بتتبني أول ما حد يفتحها، وبتتخزن أسبوع (النشر أسبوعي، وكل نشر بيبدأ بكاش جديد).
 * أي تعديل من الأدمن بيمسح الكاش فورًا (revalidatePath/Tag)، فالمدة دي مجرد حد أقصى.
 */
export const revalidate = 604800;

// صفحات بتتبني أول ما حد يفتحها، وبعدين بتتخزن جاهزة (بدل ما تتبني من الأول مع كل زيارة)
export function generateStaticParams() {
  return [];
}

/** نفس الطلب بيستدعيها مرتين (generateMetadata والصفحة): cache بيخليها تشتغل مرة واحدة بس */
const loadOnce = cache(async (slug: string, rawId: string) => {
  const category = getCategory(slug);
  if (!category) return null;
  const id = decodeURIComponent(rawId);
  let all = await listRecordings({ category: category.slug });
  let recording = all.find((r) => r.id === id);
  // تسجيل لسه متضاف: الكاش اللي في الذاكرة ممكن يكون أقدم منه، فنجيب من غير كاش قبل ما نقول مش موجود
  if (!recording) {
    all = await recordings.list({ category: category.slug });
    recording = all.find((r) => r.id === id);
  }
  return recording ? { category, all, recording } : null;
});

function load(params: Awaited<Props["params"]>) {
  return loadOnce(params.category, params.id);
}

/** تلاوات قريبة: نفس الشهر في الفروض، نفس السنة في التراويح، السور اللي حواليها في المصحف */
function related(r: Recording, all: Recording[]): Recording[] {
  const others = all.filter((x) => x.id !== r.id && (x.versionLabel ?? "") === (r.versionLabel ?? ""));
  let list: Recording[];
  if (r.surah) list = others.filter((x) => x.surah && Math.abs(x.surah - r.surah!) <= 5).sort((a, b) => a.surah! - b.surah!);
  else if (r.category === "fard") list = others.filter((x) => x.hijriYear === r.hijriYear && x.hijriMonth === r.hijriMonth);
  else if (r.hijriYear) list = others.filter((x) => x.hijriYear === r.hijriYear);
  else list = others;
  return (list.length ? list : others).slice(0, 10);
}

const PRAYER_ORDER: Record<string, number> = { fajr: 1, maghrib: 2, isha: 3 };

/** ترتيب زمني: المصحف بالسورة، والباقي بالتاريخ الهجري وبعده الصلاة، ولو مفيش تاريخ بتاريخ الإضافة */
function compareTime(a: Recording, b: Recording): number {
  if (a.category === "mushaf") return (a.surah ?? 0) - (b.surah ?? 0);
  const key = (r: Recording) =>
    (r.hijriYear ?? 0) * 1e6 + (r.hijriMonth ?? (r.night ? 9 : 0)) * 1e4 + (r.hijriDay ?? r.night ?? 0) * 10 + (PRAYER_ORDER[r.prayer ?? ""] ?? 0);
  return key(a) - key(b) || (a.addedAt ?? "").localeCompare(b.addedAt ?? "") || a.id.localeCompare(b.id);
}

/** التلاوة اللي قبلها واللي بعدها في نفس القسم (ونفس النسخة في المصحف) */
function neighbors(r: Recording, all: Recording[]): { prev?: Recording; next?: Recording } {
  const list = all.filter((x) => (x.versionLabel ?? "") === (r.versionLabel ?? "")).sort(compareTime);
  const i = list.findIndex((x) => x.id === r.id);
  if (i < 0) return {};
  return { prev: list[i - 1], next: list[i + 1] };
}

/** المدة بصيغة ISO 8601 اللي جوجل بيفهمها: ٣٧٥ ثانية ← PT6M15S */
function isoDuration(sec?: number): string | undefined {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return undefined;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `PT${h ? `${h}H` : ""}${m ? `${m}M` : ""}${s ? `${s}S` : ""}`;
}

/**
 * بيانات منظمة (JSON-LD) بتعرّف جوجل إن الصفحة تسجيل:
 * فيديو يوتيوب ← VideoObject، ملف صوت ← AudioObject، ومعاهم مسار الصفحة (Breadcrumb).
 */
function structuredData(r: Recording, category: CategoryInfo, description: string, l: L) {
  const url = `${siteUrl}${l.href(`/${r.category}/${encodeURIComponent(r.id)}`)}`;
  const common = {
    name: l.recTitle(r),
    description,
    inLanguage: "ar",
    duration: isoDuration(r.durationSec),
    url,
  };

  let media: Record<string, unknown> | null = null;
  // جوجل بيطلب تاريخ رفع للفيديو، فمن غيره منحطش VideoObject
  if (r.youtubeId && r.addedAt) {
    media = {
      "@type": "VideoObject",
      ...common,
      thumbnailUrl: [r.imageUrl ?? `https://i.ytimg.com/vi/${r.youtubeId}/hqdefault.jpg`],
      uploadDate: r.addedAt,
      embedUrl: `https://www.youtube.com/embed/${r.youtubeId}`,
    };
  } else if (r.audioUrl) {
    media = {
      "@type": "AudioObject",
      ...common,
      contentUrl: r.audioUrl,
      encodingFormat: "audio/mpeg",
      ...(r.addedAt && { uploadDate: r.addedAt }),
    };
  }

  const breadcrumb = {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: l.t("الرئيسية"), item: `${siteUrl}${l.href("/")}` },
      { "@type": "ListItem", position: 2, name: l.t(category.title), item: `${siteUrl}${l.href(`/${category.slug}`)}` },
      { "@type": "ListItem", position: 3, name: l.recTitle(r), item: url },
    ],
  };

  const graph = { "@context": "https://schema.org", "@graph": media ? [media, breadcrumb] : [breadcrumb] };
  // < بيتحول لـ \u003c عشان أي نص في العنوان ميقدرش يقفل وسم الـ script
  return JSON.stringify(graph).replace(/</g, "\\u003c");
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const data = await load(params);
  if (!data) return {};
  const { recording: r, category } = data;
  const l = pageL(params);
  const description = describe(r, category, l);
  const title = seoTitle(r, l);
  // صورة المشاركة: بتتولد مرة واحدة وتتحفظ على R2 (src/app/api/og)
  const image = { url: ogImagePath(r), width: OG_SIZE.width, height: OG_SIZE.height, alt: title };
  // الرابط الأساسي من غير ?t= وغيره، عشان روابط "شارك من الدقيقة" متتحسبش صفحات مكررة
  return pageMeta(params, `/${r.category}/${encodeURIComponent(r.id)}`, {
    title,
    description,
    openGraph: { title, description, type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  });
}

/** السور اللي في التلاوة (أول اتنين)، لو اسمها مش في العنوان أصلًا */
function surahsFor(r: Recording, l: L): string[] {
  if (r.category === "mushaf") return [];
  const title = l.recTitle(r);
  return surahsMentioned(r)
    .slice(0, 2)
    .map((n) => l.surahTitle(n))
    .filter((s) => !title.includes(s.replace(/^سورة |^Surah /, "")));
}

/**
 * عنوان الصفحة في جوجل: اسم التلاوة + السورة، لأن الناس بتدوّر بالسورة:
 * «صلاة العشاء، ١٤ جمادى الآخرة ١٤٤٨ هـ · سورة يوسف»
 */
function seoTitle(r: Recording, l: L): string {
  const surahs = surahsFor(r, l);
  return surahs.length ? `${l.recTitle(r)} · ${surahs.join(l.comma)}` : l.recTitle(r);
}

/** وصف الصفحة: السطر الوصفي + السور + "الفروض من المسجد الحرام بصوت الشيخ ياسر الدوسري" */
function describe(r: Recording, category: CategoryInfo, l: L): string {
  const surahs = surahsFor(r, l);
  return [
    l.recSubtitle(r),
    surahs.length ? surahs.join(l.comma) : "",
    l.t("{x} بصوت الشيخ ياسر الدوسري", { x: l.t(category.title) }),
    l.t("استماع بدون إعلانات."),
  ]
    .filter(Boolean)
    .join(l.comma);
}

export default async function RecordingPage(props: Props) {
  const params = await props.params;
  const data = await load(params);
  if (!data) notFound();
  const { recording, all, category } = data;
  const more = related(recording, all);
  const { prev, next } = neighbors(recording, all);
  // تلاوات تانية لنفس السورة من كل الأقسام (أول سورة في التلاوة)، الأحدث الأول
  const surahs = recording.category === "mushaf" ? [] : surahsMentioned(recording);
  const firstSurah = surahs[0];
  const surahAll = firstSurah ? ((await surahIndex()).get(firstSurah) ?? []).filter((x) => x.id !== recording.id) : [];
  const sameSurah = firstSurah
    ? surahAll
        .filter((x) => !more.some((m) => m.id === x.id))
        .sort((a, b) => Number(a.category === "mushaf") - Number(b.category === "mushaf") || compareTime(b, a))
        .slice(0, 6)
    : [];
  const l = pageL(params);
  const description = describe(recording, category, l);

  // نص السورة وتوقيت الآيات: للمصحف الصوتي من mp3quran بس (التوقيت مربوط بالتسجيل ده)
  let text: SurahText | null = null;
  let timings: AyahTiming[] = [];
  if (recording.category === "mushaf" && recording.surah) {
    const [t, tm] = await Promise.allSettled([
      surahText(recording.surah),
      recording.audioUrl.includes("mp3quran") ? surahTimings(recording.surah) : Promise.resolve([]),
    ]);
    if (t.status === "fulfilled") text = t.value;
    if (tm.status === "fulfilled") timings = tm.value;
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData(recording, category, description, l) }} />
      <div aria-hidden className="pattern-stars page-pattern" />
      <div className="flex flex-col gap-[22px] md:gap-14">
        {/* الموبايل: رأس بخلفية من لون الغلاف و«⋯». من md وفوق: زي ما هو */}
        <div className="md:hidden">
          <RecordingHeroMobile recording={recording} queue={[recording, ...more]} />
        </div>
        <div className="hidden md:block">
          <RecordingDetail recording={recording} queue={[recording, ...more]} />
        </div>
        {text && (
          <TextOrCover>
            <AyahFollow
              recording={recording}
              ayahs={text.ayahs}
              basmala={text.basmala}
              timings={timings}
            />
          </TextOrCover>
        )}
        {recording.category === "taraweeh" && recording.night && recording.hijriYear && (
          <Link
            href={`/nights/${recording.hijriYear}/${recording.night}`}
            className="flex items-center justify-between gap-3 rounded-3xl border border-gold/30 bg-gold/5 px-5 py-4 transition-colors hover:border-gold/60"
          >
            <span className="flex flex-col">
              <span className="text-xs font-semibold text-gold">{l.t("صفحة الليلة")}</span>
              <b className="font-semibold">{l.t("كل تسجيلات ليلة {n} رمضان {y} هـ", { n: l.toArabicDigits(recording.night), y: l.toArabicDigits(recording.hijriYear) })}</b>
            </span>
            <span aria-hidden className="text-gold-soft">{l.en ? "→" : "←"}</span>
          </Link>
        )}
        {(prev || next) && (
          <nav aria-label={l.t("التنقل بين التلاوات")} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 md:hidden">
            <NeighborPill r={prev} dir="prev" l={l} />
            <NeighborPill r={next} dir="next" l={l} />
          </nav>
        )}
        {(prev || next) && (
          <nav aria-label={l.t("التنقل بين التلاوات")} className="hidden gap-3 md:grid md:grid-cols-2">
            <NeighborCard r={prev} dir="prev" category={category} l={l} />
            <NeighborCard r={next} dir="next" category={category} l={l} />
          </nav>
        )}
        {sameSurah.length > 0 && (
          <section aria-labelledby="same-surah-title" className="flex flex-col gap-1 md:gap-4">
            {/* الموبايل: «يونس في صلوات تانية» وعدد تلاواتها */}
            <div className="flex items-baseline justify-between md:hidden">
              <h2 className="text-[19px] font-bold leading-[26px]">
                {l.en ? `${l.surahName(firstSurah)} in other prayers` : `${l.surahName(firstSurah)} في صلوات تانية`}
              </h2>
              <Link href={`/surah/${firstSurah}`} className="text-[13px] font-semibold text-gold-soft">
                {l.recitationsLabel(surahAll.length)}
              </Link>
            </div>
            <div className="hidden items-center gap-4 px-1 md:flex">
              <h2 id="same-surah-title" className="font-display text-2xl font-bold text-gold-soft">
                {l.t("تلاوات أخرى لـ{x}", { x: l.surahTitle(firstSurah) })}
              </h2>
              <span aria-hidden className="h-px flex-1 bg-gradient-to-l from-gold/30 to-transparent" />
              <Link href={`/surah/${firstSurah}`} className="shrink-0 text-sm font-semibold text-gold-soft underline-offset-4 hover:underline">
                {l.t("عرض الكل")}
              </Link>
            </div>
            {/* الموبايل: صفوف صغيرة زي التصميم. من md وفوق: القايمة */}
            <ul className="flex flex-col md:hidden">
              {sameSurah.map((x) => (
                <li key={x.id}>
                  <Link href={`/${x.category}/${x.id}`} className="flex items-center gap-3 py-2">
                    <RecordingCover recording={x} sizes="48px" className="h-12 w-12 flex-none rounded-xl" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold leading-5">{l.recTitle(x)}</span>
                      <span className="truncate text-xs text-muted">{[l.recSubtitle(x), l.formatDuration(x.durationSec)].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full border border-line-strong">
                      <PlayIcon className="h-[13px] w-[13px]" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
              <RecordingList items={sameSurah} />
            </div>
          </section>
        )}
        {more.length > 0 && (
          <section aria-labelledby="more-title" className="hidden flex-col gap-4 md:flex">
            <div className="flex items-center gap-4 px-1">
              <h2 id="more-title" className="font-display text-2xl font-bold text-gold-soft">
                {l.t("من {x} أيضًا", { x: l.t(category.title) })}
              </h2>
              <span aria-hidden className="h-px flex-1 bg-gradient-to-l from-gold/30 to-transparent" />
            </div>
            {/* أغلفة بالصف زي «مشابه» في صفحة الفيلم */}
            <ul className="grid grid-cols-4 gap-4 lg:grid-cols-6">
              {more.slice(0, 12).map((x) => (
                <li key={x.id}>
                  <Link href={`/${x.category}/${x.id}`} className="group flex flex-col gap-2">
                    <RecordingCover
                      recording={x}
                      sizes="180px"
                      label={x.surah ?? x.night ? l.toArabicDigits((x.surah ?? x.night)!) : undefined}
                      className="aspect-square w-full rounded-2xl transition-transform group-hover:-translate-y-1"
                    />
                    <span className="line-clamp-2 text-sm font-semibold leading-5 group-hover:text-gold-soft">{l.recTitle(x)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
/** كارت التلاوة السابقة أو التالية. لو مفيش (أحدث تلاوة)، بيقترح الإشعارات */
function NeighborCard({ r, dir, category, l }: { r?: Recording; dir: "prev" | "next"; category: CategoryInfo; l: L }) {
  const label = dir === "prev" ? l.t("السابقة") : l.t("التالية");
  const cls = `glass-card flex min-h-[88px] flex-col justify-center gap-1 rounded-2xl p-4 ${dir === "next" ? "sm:items-end sm:text-end" : ""}`;
  if (!r) {
    if (dir === "prev" || category.slug === "mushaf") return <div className="hidden sm:block" />;
    return (
      <div className={`${cls} opacity-70`}>
        <span className="text-xs font-semibold text-gold">{label}</span>
        <span className="font-semibold">{l.t("لسه متنزلتش")}</span>
        <span className="text-xs text-muted">{l.t("فعّل الإشعارات يوصلك أول ما تتضاف")}</span>
      </div>
    );
  }
  return (
    <Link href={`/${r.category}/${r.id}`} className={`${cls} transition-colors hover:border-gold/40`}>
      <span className="text-xs font-semibold text-gold">{dir === "prev" ? `→ ${label}` : `${label} ←`}</span>
      <span className="line-clamp-1 font-semibold">{l.recTitle(r)}</span>
      <span className="line-clamp-1 text-xs text-muted">{[l.recSubtitle(r), l.formatDuration(r.durationSec)].filter(Boolean).join(" · ")}</span>
    </Link>
  );
}

/** اسم قصير للتلاوة اللي قبلها/بعدها على الموبايل: «العشاء ٢٢»، «ليلة ١٥»، «سورة مريم» */
function shortName(r: Recording, l: L): string {
  if (r.category === "fard" && r.prayer) {
    const name = l.en ? PRAYER_LABELS_EN[r.prayer] : PRAYER_LABELS[r.prayer];
    return r.hijriDay ? `${name} ${l.toArabicDigits(r.hijriDay)}` : name;
  }
  if (r.night) return `${l.t("ليلة")} ${l.toArabicDigits(r.night)}`;
  if (r.surah) return l.surahTitle(r.surah);
  return l.recTitle(r);
}

/** الموبايل: «قبلها» و«بعدها» في كبسولتين صغيرين جنب بعض */
function NeighborPill({ r, dir, l }: { r?: Recording; dir: "prev" | "next"; l: L }) {
  if (!r) return <span />;
  return (
    <Link
      href={`/${r.category}/${r.id}`}
      className={`flex h-14 min-w-0 items-center gap-2 overflow-hidden rounded-2xl border border-line bg-surface px-3 ${dir === "next" ? "justify-end text-end" : ""}`}
    >
      {dir === "prev" && <Chev dir="prev" />}
      {/* min-w-0 + max-w-full: الاسم الطويل بيتقص بـ «…» جوه كبسولته، ومبيركبش على اللي جنبها */}
      <span className={`flex min-w-0 max-w-full flex-1 flex-col ${dir === "next" ? "items-end" : ""}`}>
        <span className="text-[10px] leading-[13px] text-muted">{dir === "prev" ? l.t("قبلها") : l.t("بعدها")}</span>
        <span className="block max-w-full truncate text-sm font-semibold leading-[19px]">{shortName(r, l)}</span>
      </span>
      {dir === "next" && <Chev dir="next" />}
    </Link>
  );
}

const Chev = ({ dir }: { dir: "prev" | "next" }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`h-[18px] w-[18px] flex-none text-gold ${dir === "prev" ? "ltr:rotate-180" : "rtl:rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <path d="m9 6 6 6-6 6" />
  </svg>
);
