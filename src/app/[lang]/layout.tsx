import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/SiteShell";
import { loadSeasonMode } from "@/lib/admin/seasonStore";
import { isLang, LANGS, makeL, type Lang } from "@/lib/i18n";
// رابط الموقع الأساسي: مهم عشان صور المشاركة على واتساب تبقى روابط كاملة
import { siteUrl } from "@/lib/site";
import "../globals.css";

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata(props: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const params = await props.params;
  const lang = isLang(params.lang) ? params.lang : "ar";
  const { t } = makeL(lang);
  return {
    // مهم: من غيره صور المشاركة بتطلع على localhost
    metadataBase: new URL(siteUrl),
    // إثبات ملكية الموقع في Google Search Console
    verification: { google: "v3IbwRUUCDYnfZeFGobAaK9OaY84KwW2vUGszuFRF2E" },
    title: { default: t("الشيخ ياسر الدوسري"), template: `%s | ${t("الشيخ ياسر الدوسري")}` },
    description: t("تلاوات الشيخ ياسر الدوسري من المسجد الحرام أولًا بأول، والمصحف كاملًا بصوته، مع ورد يومي وجدول الإمامة."),
    keywords: ["ياسر الدوسري", "الشيخ ياسر الدوسري", "تلاوات ياسر الدوسري", "ياسر الدوسري mp3", "تراويح ياسر الدوسري", "Yasser Al-Dosari"],
    applicationName: t("ياسر الدوسري"),
    appleWebApp: { capable: true, title: t("ياسر الدوسري"), statusBarStyle: "black-translucent" },
    manifest: lang === "en" ? "/manifest-en.webmanifest" : "/manifest.webmanifest",
    // صورة المشاركة الافتراضية (واتساب وغيره) لأي صفحة ملهاش صورة خاصة
    openGraph: {
      siteName: t("تلاوات الشيخ ياسر الدوسري"),
      locale: lang === "en" ? "en_US" : "ar_SA",
      type: "website",
      images: [{ url: "/og.jpg", width: 1200, height: 630, alt: t("الشيخ ياسر الدوسري، إمام وخطيب المسجد الحرام") }],
    },
    twitter: { card: "summary_large_image", images: ["/og.jpg"] },
  };
}

export const viewport: Viewport = {
  themeColor: "#F4EEE1",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * بيانات منظّمة (JSON-LD) بتقول لجوجل اسم الموقع وأسماءه التانية وإن فيه بحث،
 * عشان يظهر باسمه الصح في النتايج ويفهم إن البحث عن «تلاوات ياسر الدوسري» يقصده.
 */
function siteJsonLd(lang: Lang) {
  const { t } = makeL(lang);
  const home = lang === "en" ? `${siteUrl}/en` : `${siteUrl}/`;
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: t("تلاوات الشيخ ياسر الدوسري"),
    alternateName: ["تلاوات ياسر الدوسري", "موقع الشيخ ياسر الدوسري", "Yasser Al-Dosari Recitations", "dosari-quran.com"],
    url: home,
    inLanguage: lang,
    description: t("تلاوات الشيخ ياسر الدوسري من المسجد الحرام أولًا بأول، والمصحف كاملًا بصوته، مع ورد يومي وجدول الإمامة."),
    about: {
      "@type": "Person",
      name: t("الشيخ ياسر الدوسري"),
      alternateName: ["ياسر الدوسري", "ياسر بن راشد الدوسري", "د. ياسر الدوسري", "Yasser Al-Dosari", "Yasser Al-Dossary", "Yasser Aldosari"],
      jobTitle: t("إمام وخطيب المسجد الحرام"),
      worksFor: { "@type": "Place", name: t("المسجد الحرام") },
    },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${siteUrl}${lang === "en" ? "/en" : ""}/search?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

export default async function LangLayout(props: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const params = await props.params;

  const {
    children
  } = props;

  if (!isLang(params.lang)) notFound();
  const jsonLd = JSON.stringify(siteJsonLd(params.lang)).replace(/</g, "\\u003c");
  // وضع رمضان من لوحة التحكم (تلقائي، أو رمضان/عادي لكل الناس)
  const seasonMode = await loadSeasonMode();
  return (
    <SiteShell lang={params.lang} seasonMode={seasonMode}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      {children}
    </SiteShell>
  );
}
