import type { Metadata } from "next";
import Link from "@/lib/i18n/nav";
import { notFound } from "next/navigation";
import { RecordingList } from "@/components/RecordingList";
import { siteUrl } from "@/lib/site";
import { surahIndex } from "@/lib/cachedData";
import type { Recording } from "@/types";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";

export const revalidate = 604800; // أسبوع، واللوحة بتمسح الكاش لما تتغير

// الـ ١١٤ سورة بتتبني وقت الـ build (وقت الـ build مش بيتحسب من CPU الـ functions)
export function generateStaticParams() {
  return Array.from({ length: 114 }, (_, i) => ({ n: String(i + 1) }));
}

// لو صفحة سورة مش في الكاش (مثلًا بعد مسح الكاش من اللوحة) بتتبني وقتها بدل ما ترجع «غير موجودة».
// أي رقم غير ١–١١٤ بيرجع 404 من parse تحت.
export const dynamicParams = true;

interface Props {
  params: Promise<{ n: string } & LangParams>;
}

function parse(s: string): number | null {
  const n = Number(s);
  return Number.isInteger(n) && n >= 1 && n <= 114 ? n : null;
}

/** المصحف الأول (الصوت قبل الفيديو)، وبعده الصلوات الأحدث الأول */
function split(items: Recording[]) {
  const mushaf = items.filter((r) => r.category === "mushaf").sort((a, b) => Number(!!a.youtubeId) - Number(!!b.youtubeId));
  const prayers = items
    .filter((r) => r.category !== "mushaf")
    .sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""));
  return { mushaf, prayers };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const n = parse(params.n);
  if (!n) return {};
  const l = pageL(params);
  const name = l.surahName(n);
  const { prayers } = split((await surahIndex()).get(n) ?? []);
  // الكلمات اللي الناس بتدوّر بيها فعلًا (من Search Console): «سورة البقرة ياسر الدوسري مكتوبة» و«بدون اعلانات»
  const title = l.t("سورة {s} بصوت ياسر الدوسري مكتوبة | استماع بدون إعلانات", { s: name });
  const description = prayers.length
    ? l.t("استمع إلى سورة {s} كاملة بصوت الشيخ ياسر الدوسري مع النص مكتوبًا آية بآية، و{n} تلاوة منها في صلوات المسجد الحرام. بدون إعلانات.", {
        s: name,
        n: l.toArabicDigits(prayers.length),
      })
    : l.t("استمع إلى سورة {s} كاملة بصوت الشيخ ياسر الدوسري مع النص مكتوبًا آية بآية. بدون إعلانات.", { s: name });
  const meta = pageMeta(params, `/surah/${n}`, {
    description,
    // لازم الصورة هنا كمان: openGraph في الصفحة بيستبدل بتاع الـ layout كله
    openGraph: { title, description, url: `${siteUrl}${l.href(`/surah/${n}`)}`, images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
  });
  // العنوان كامل من غير «| الشيخ ياسر الدوسري» اللي بيتضاف لباقي الصفحات (الاسم فيه أصلًا)
  return { ...meta, title: { absolute: title } };
}

export default async function SurahPage(props: Props) {
  const params = await props.params;
  const n = parse(params.n);
  if (!n) notFound();
  const { t, surahName, surahTitle, toArabicDigits, href } = pageL(params);
  const name = surahName(n);
  const { mushaf, prayers } = split((await surahIndex()).get(n) ?? []);

  const url = `${siteUrl}${href(`/surah/${n}`)}`;
  // بيانات منظّمة: الصفحة مجموعة تلاوات للسورة، ومسارها (الرئيسية ← السور ← السورة)
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: t("سورة {s} بصوت الشيخ ياسر الدوسري", { s: name }),
        url,
        inLanguage: params.lang === "en" ? "en" : "ar",
        about: { "@type": "Thing", name: surahTitle(n) },
        hasPart: [...mushaf, ...prayers].slice(0, 20).map((r) => ({
          "@type": "AudioObject",
          name: r.title,
          url: `${siteUrl}${href(`/${r.category}/${encodeURIComponent(r.id)}`)}`,
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: t("الرئيسية"), item: `${siteUrl}${href("/")}` },
          { "@type": "ListItem", position: 2, name: t("السور"), item: `${siteUrl}${href("/surah")}` },
          { "@type": "ListItem", position: 3, name: surahTitle(n), item: url },
        ],
      },
    ],
  }).replace(/</g, "\\u003c");

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <div aria-hidden className="pattern-stars page-pattern" />
      <div className="flex flex-col gap-10">
        <header className="flex flex-col gap-3">
          <Link href="/surah" className="self-start text-[15px] font-medium text-gold underline-offset-4 hover:underline">
            
            {t("السور")}
          </Link>
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">{surahTitle(n)}</h1>
          <p className="text-lg text-muted">{t("بصوت الشيخ ياسر الدوسري")}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <Link
              href={`/quran/${n}`}
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-[15px] font-semibold text-gold-soft transition-colors hover:border-gold/50"
            >
              
              {t("اقرأ السورة مكتوبة")}
            </Link>
          </div>
        </header>

        {/* السورة اللي قبلها واللي بعدها: كبسولتين جنب بعض زي صفحة التلاوة */}
        <nav aria-label={t("التنقل بين السور")} className="-mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 sm:gap-3">
          {n > 1 ? <SurahPill n={n - 1} dir="prev" label={t("السورة السابقة")} name={surahName(n - 1)} /> : <span />}
          {n < 114 ? <SurahPill n={n + 1} dir="next" label={t("السورة التالية")} name={surahName(n + 1)} /> : <span />}
        </nav>

        {mushaf.length > 0 && (
          <section aria-labelledby="mushaf-title" className="flex flex-col gap-4">
            <h2 id="mushaf-title" className="px-1 font-display text-2xl font-bold text-gold-soft">
              
              {t("التلاوة الكاملة مع النص مكتوبًا")}
            </h2>
            <RecordingList items={mushaf} />
          </section>
        )}

        <section aria-labelledby="prayers-title" className="flex flex-col gap-4">
          <h2 id="prayers-title" className="px-1 font-display text-2xl font-bold text-gold-soft">
            
            {t("في صلوات المسجد الحرام")}
            {prayers.length > 0 && <span className="ms-2 text-base font-normal text-muted">({toArabicDigits(prayers.length)})</span>}
          </h2>
          {prayers.length > 0 ? (
            <RecordingList items={prayers} />
          ) : (
            <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">
              
              {t("لم نجد تلاوات من سورة {s} في الصلوات حتى الآن.", { s: name })}
            </p>
          )}
        </section>
      </div>
    </>
  );
}

function SurahPill({ n, dir, label, name }: { n: number; dir: "prev" | "next"; label: string; name: string }) {
  return (
    <Link
      href={`/surah/${n}`}
      className={`flex h-14 min-w-0 items-center gap-2 overflow-hidden rounded-2xl border border-line bg-surface px-3 transition-colors hover:border-gold/50 sm:h-16 sm:px-4 ${dir === "next" ? "justify-end text-end" : ""}`}
    >
      {dir === "prev" && <Chev dir="prev" />}
      <span className={`flex min-w-0 max-w-full flex-1 flex-col ${dir === "next" ? "items-end" : ""}`}>
        <span className="text-[10px] leading-[13px] text-muted sm:text-xs">{label}</span>
        <span className="block max-w-full truncate text-sm font-semibold leading-[19px] sm:text-base">{name}</span>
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