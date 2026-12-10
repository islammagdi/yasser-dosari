import type { Metadata } from "next";
import type { Recording } from "@/types";
import Link from "@/lib/i18n/nav";
import { SurahStickyBar } from "@/components/SurahStickyBar";
import { notFound } from "next/navigation";
import { QuranReader } from "@/components/QuranReader";
import { surahText, surahTranslation } from "@/lib/api/quranText";
import { langOf, pageL, pageMeta, type LangParams } from "@/lib/i18n/server";
import { juzOf } from "@/lib/quranParts";
import { surahIndex as recordingsBySurah } from "@/lib/cachedData";
import { surahIndex as quranIndex } from "@/lib/api/quranText";
import { SurahListenCard, SurahNameFrame, SurahReaderHeader } from "@/components/SurahReaderMobile";

interface Props {
  params: Promise<{ surah: string } & LangParams>;
}

/** النص مش بيتغيّر: الصفحة بتتبني أول ما حد يفتحها وبتتخزن شهر */
export const revalidate = 2592000;

/** مفيش صفحات بتتبني وقت الـ build، كل سورة بتتبني أول ما حد يفتحها */
export function generateStaticParams() {
  return [];
}

function parse(s: string): number | null {
  const n = Number(s);
  return Number.isInteger(n) && n >= 1 && n <= 114 ? n : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const n = parse(params.surah);
  if (!n) return {};
  const { t, surahTitle } = pageL(params);
  const title = surahTitle(n);
  return pageMeta(params, `/quran/${n}`, {
    title: t("{x} مكتوبة بالرسم العثماني مع الصوت", { x: title }),
    description: t("اقرأ {x} مكتوبة بالرسم العثماني، واستمع لها بصوت الشيخ ياسر الدوسري. بدون إعلانات.", { x: title }),
  });
}

export default async function SurahReadPage(props: Props) {
  const params = await props.params;
  const n = parse(params.surah);
  if (!n) notFound();
  const { t, surahName, surahTitle, toArabicDigits } = pageL(params);
  const en = langOf(params) === "en";

  let text;
  try {
    text = await surahText(n);
  } catch {
    text = null;
  }
  // النسخة الإنجليزي: ترجمة المعاني تحت كل آية
  const translation = en ? await surahTranslation(n) : undefined;

  // الموبايل: «اسمع الشيخ يقرأها» (المصحف المرتل الأول) وعدد الصلوات اللي فيها السورة، ومكية/مدنية للهيدر
  const [bySurah, index] = await Promise.all([recordingsBySurah().catch(() => new Map()), quranIndex().catch(() => [])]);
  const items: Recording[] = bySurah.get(n) ?? [];
  const mushafRec =
    items.filter((r) => r.category === "mushaf").sort((a, b) => Number(!!a.youtubeId) - Number(!!b.youtubeId) || Number(!!a.versionLabel) - Number(!!b.versionLabel))[0] ?? null;
  const prayers = items.filter((r) => r.category !== "mushaf").length;
  const type = index.find((s) => s.n === n)?.type;
  const mobileSub = [t("الجزء {n}", { n: toArabicDigits(juzOf(n, 1)) }), type ? t(type) : ""].filter(Boolean).join(" · ");

  const nav = "glass-card flex min-h-12 flex-1 items-center gap-2 rounded-2xl px-4 text-sm transition-colors hover:bg-fg/5";

  return (
    <>
      <div aria-hidden className="pattern-stars page-pattern max-md:hidden" />
      <SurahReaderHeader surah={n} sub={mobileSub} />
      <div className="mx-auto flex max-w-4xl flex-col gap-6 max-md:px-1.5">
        <nav aria-label={t("مسار الصفحة")} className="text-sm text-muted max-md:hidden">
          <Link href="/quran" className="hover:text-text">
            
            {t("القرآن الكريم")}
          </Link>
          <span aria-hidden> / </span>
          <span>{surahTitle(n)}</span>
        </nav>

        <div className="contents max-md:hidden">
        <SurahStickyBar
          anchorId="surah-head"
          title={surahTitle(n)}
          sub={t("السورة {n} · الجزء {j}", { n: toArabicDigits(n), j: toArabicDigits(juzOf(n, 1)) })}
          listenHref={`/mushaf/mushaf-${String(n).padStart(3, "0")}`}
        />

        </div>
        <header id="surah-head" className="flex flex-wrap items-end justify-between gap-4 max-md:hidden">
          <div className="flex flex-col gap-1">
            <span className="text-sm text-gold-soft">
              
              {t("السورة {n} · الجزء {j}", { n: toArabicDigits(n), j: toArabicDigits(juzOf(n, 1)) })}
            </span>
            <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">{surahTitle(n)}</h1>
          </div>
          <Link
            href={`/mushaf/mushaf-${String(n).padStart(3, "0")}`}
            className="flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            <span aria-hidden>▶</span>
            
            {t("استمع بصوت الشيخ")}
          </Link>
        </header>

        {text ? (
          <div>
          <SurahNameFrame surah={n} />
          <QuranReader surah={n} ayahs={text.ayahs} basmala={text.basmala} translation={translation} />
          </div>
        ) : (
          <p className="glass-card rounded-3xl px-6 py-10 text-center text-muted">
            
            {t("تعذّر تحميل نص السورة الآن. حاول مرة أخرى بعد قليل.")}
          </p>
        )}

        <SurahListenCard surah={n} rec={mushafRec} prayers={prayers} />

        <div className="flex gap-3">
          {n > 1 && (
            <Link href={`/quran/${n - 1}`} className={nav}>
              <span aria-hidden className="rtl:rotate-0 ltr:rotate-180">→</span>
              <span className="flex flex-col">
                <span className="text-xs text-muted">{t("السابقة")}</span>
                <span className="font-semibold">{surahName(n - 1)}</span>
              </span>
            </Link>
          )}
          {n < 114 && (
            <Link href={`/quran/${n + 1}`} className={`${nav} justify-end text-end`}>
              <span className="flex flex-col">
                <span className="text-xs text-muted">{t("التالية")}</span>
                <span className="font-semibold">{surahName(n + 1)}</span>
              </span>
              <span aria-hidden className="rtl:rotate-0 ltr:rotate-180">←</span>
            </Link>
          )}
        </div>
      </div>
    </>
  );
}