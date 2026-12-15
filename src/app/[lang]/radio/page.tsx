import type { Metadata } from "next";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";
import { RadioView } from "@/components/RadioView";
import { RadioMobile } from "@/components/RadioMobile";
import { recordings } from "@/lib/api";
import type { Category, Recording } from "@/types";

const DESC = "إذاعة الشيخ ياسر الدوسري: تلاوات مختارة عشوائيًا تشتغل ورا بعض من غير توقف.";

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  // العنوان كامل: الناس بتدوّر «إذاعة ياسر الدوسري»، و«بدون إعلانات» بيفرّقها عن يوتيوب في النتايج
  const { t } = pageL(params);
  return { ...pageMeta(params, "/radio", { description: DESC }), title: { absolute: t("إذاعة الشيخ ياسر الدوسري | تلاوات متواصلة بدون إعلانات") } };
}

// نفس تحديث باقي الصفحات: التلاوات الجديدة بتدخل الإذاعة تلقائيًا
export const revalidate = 3600;

/** الأقسام اللي بتدخل الإذاعة: التلاوات بس (من غير الخطب والدروس) */
const RADIO_CATEGORIES: Category[] = ["fard", "taraweeh", "rare", "mushaf"];

export default async function RadioPage() {
  const lists = await Promise.all(RADIO_CATEGORIES.map((c) => recordings.list({ category: c }).catch(() => [] as Recording[])));
  // الإذاعة صوت بس: تسجيلات يوتيوب محتاجة لوحة فيديو ظاهرة فمينفعش تشتغل في الخلفية
  const pool = lists
    .flat()
    .filter((r) => r.audioUrl && !r.youtubeId)
    .map(({ searchText: _s, ...r }) => r);

  return (
    <>
      {/* الموبايل: تاب الإذاعة الجديد (القنوات وشاشة على الهواء). الكمبيوتر زي ما هو */}
      <div className="md:hidden">
        <RadioMobile pool={pool} />
      </div>
      <div className="hidden md:block">
        <div aria-hidden className="pattern-stars page-pattern" />
        <RadioView pool={pool} />
      </div>
    </>
  );
}
