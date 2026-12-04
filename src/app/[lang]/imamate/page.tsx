import type { Metadata } from "next";
import { recordings } from "@/lib/api";
import { NIGHT_PART_LABELS, makkahToday } from "@/lib/imamate";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";
import type { L } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";
import type { ImamateSlot } from "@/types";
import { ImamateAlerts } from "@/components/ImamateAlerts";
import { RecordingList } from "@/components/RecordingList";
import { newestPrayed } from "@/lib/sort";

/** عدد آخر الصلوات اللي بتظهر تحت الجدول (٤ + «عرض الكل» = صف واحد على الشاشة الكبيرة) */
const LATEST = 4;

export const revalidate = 3600;

export function generateMetadata({ params }: { params: LangParams }): Metadata {
  return pageMeta(params, "/imamate", {
    title: "جدول إمامة الشيخ",
    description: "مواعيد إمامة الشيخ ياسر الدوسري في المسجد الحرام حسب الجدول المعلن، مع اشتراك في التقويم يضيف المواعيد الجديدة تلقائيًا.",
  });
}

/** "05:12" ← "٥:١٢ ص" بتوقيت مكة */
function clock(hhmm: string, { toArabicDigits, en }: L): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (en) return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  return `${toArabicDigits(h % 12 || 12)}:${String(m).padStart(2, "0").replace(/\d/g, (d) => toArabicDigits(Number(d)))} ${h < 12 ? "ص" : "م"}`;
}

function groupByDay(slots: ImamateSlot[]): [string, ImamateSlot[]][] {
  const days = new Map<string, ImamateSlot[]>();
  for (const s of slots) days.set(s.date, [...(days.get(s.date) ?? []), s]);
  return Array.from(days.entries());
}

export default async function ImamatePage({ params }: { params: LangParams }) {
  const l = pageL(params);
  const { t, hijriDayLabel, imamatePrayer } = l;
  const [slots, fard] = await Promise.all([recordings.imamate(), recordings.list({ category: "fard" })]);
  // آخر صلوات الشيخ: اللي جاي للجدول يقدر يسمع على طول
  const latest = newestPrayed(fard).slice(0, LATEST);
  const today = makkahToday(new Date());
  const upcoming = slots
    .filter((s) => s.date >= today)
    .sort((a, b) => (a.date + (a.start ?? "")).localeCompare(b.date + (b.start ?? "")));
  const days = groupByDay(upcoming);

  // webcal:// بيفتح تطبيق التقويم على الجهاز مباشرة (آيفون وماك وأوتلوك)
  const feed = `${siteUrl}/imamate.ics`;
  const webcal = feed.replace(/^https?:/, "webcal:");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;

  return (
    <>
      <div aria-hidden className="pattern-stars page-pattern" />
      <div className="flex flex-col gap-10">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">{t("جدول إمامة الشيخ")}</h1>
          <p className="max-w-2xl text-lg leading-8 text-muted">
            
            {t("مواعيد إمامة الشيخ ياسر الدوسري في المسجد الحرام حسب الجدول الأسبوعي المعلن. الأوقات المذكورة هي وقت الأذان بتوقيت مكة المكرمة، وتُقام الصلاة بعده بدقائق.")}
          </p>
        </header>

        <ImamateAlerts />

        <section aria-labelledby="subscribe-title" className="glass-card flex flex-col gap-4 rounded-3xl p-5 sm:p-6">
          <div className="flex flex-col gap-1">
            <h2 id="subscribe-title" className="font-display text-2xl font-bold text-gold-soft">
              
              {t("اشترك في التقويم")}
            </h2>
            <p className="leading-7 text-muted">
              
              {t("اشترك مرة واحدة، وكل موعد جديد يُعلَن ينزل في تقويم جوالك تلقائيًا، مع تنبيه قبل الصلاة بنصف ساعة.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={google}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 text-[15px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              
              {t("تقويم Google")}
            </a>
            <a
              href={webcal}
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-[15px] font-semibold text-gold-soft transition-colors hover:border-gold/50"
            >
              
              {t("تقويم الآيفون والجهاز")}
            </a>
          </div>
          <p className="text-sm leading-6 text-muted">
            
            {t("تطبيق آخر؟ أضف هذا الرابط كتقويم بالاشتراك:")}{" "}
            <span dir="ltr" className="select-all break-all font-mono text-[13px] text-text">
              {feed}
            </span>
          </p>
        </section>

        <section aria-labelledby="schedule-title" className="flex flex-col gap-4">
          <h2 id="schedule-title" className="px-1 font-display text-2xl font-bold text-gold-soft">
            
            {t("المواعيد القادمة")}
          </h2>
          {days.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">
              
              {t("لا توجد إمامة معلنة حاليًا، ويُعلن الجدول أسبوعيًا. اشترك في التقويم ليصلك الموعد فور إعلانه.")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {days.map(([date, list]) => (
                <li
                  key={date}
                  className={`flex flex-col gap-2 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                    date === today ? "border-gold/40 bg-gold/5" : "border-line"
                  }`}
                >
                  <span className="font-semibold">
                    {hijriDayLabel(date)}
                    {date === today && <span className="ms-2 text-sm font-medium text-gold">{t("اليوم")}</span>}
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {list.map((s) => (
                      <span
                        key={s.id}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ${s.backup ? "border border-dashed border-line-strong opacity-75" : "bg-fg/5"}`}
                      >
                        <span className={`font-semibold ${s.backup ? "text-muted" : "text-gold-soft"}`}>
                          {s.prayer === "jumuah" ? t("خطبة وصلاة الجمعة") : imamatePrayer(s.prayer)}
                        </span>
                        {s.backup && <span className="text-muted">{t("(احتياطي)")}</span>}
                        {s.part && <span className="text-muted">({t(NIGHT_PART_LABELS[s.part])})</span>}
{s.start && <span className="text-muted">{t("الأذان")} {clock(s.start, l)}</span>}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {latest.length > 0 && (
          <section aria-labelledby="latest-title" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1 px-1">
              <h2 id="latest-title" className="font-display text-2xl font-bold text-gold-soft">
                {t("آخر صلوات الشيخ في الحرم")}
              </h2>
              <p className="leading-7 text-muted">{t("فاتتك الصلاة؟ اسمعها كاملة من غير إعلانات.")}</p>
            </div>
            <RecordingList
              items={latest}
              mobileRows
              more={{ href: "/fard", label: t("عرض كل {x}", { x: t("الفروض") }), remaining: Math.max(0, fard.length - latest.length) }}
            />
          </section>
        )}
      </div>
    </>
  );
}