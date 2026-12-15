import { PlayLatest } from "@/components/PlayLatest";
import type { Metadata } from "next";
import { recordings } from "@/lib/api";
import { NIGHT_PART_LABELS, makkahToday, nextSlot } from "@/lib/imamate";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";
import type { L } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";
import type { ImamateSlot } from "@/types";
import { ImamateAlerts } from "@/components/ImamateAlerts";
import { CalendarButtons } from "@/components/CalendarButtons";
import { RecordingList } from "@/components/RecordingList";
import { newestPrayed } from "@/lib/sort";

/** عدد آخر الصلوات اللي بتظهر تحت الجدول (٤ + «عرض الكل» = صف واحد على الشاشة الكبيرة) */
const LATEST = 4;

export const revalidate = 3600;

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  const l = pageL(params);
  // الكلمات اللي الناس بتدوّر بيها (Search Console): "yasser al dosari schedule" و"makkah schedule"
  const title = l.t("جدول إمامة الشيخ ياسر الدوسري اليوم | الحرم المكي");
  // الصلاة الجاية في الوصف، فبيتجدد لوحده مع الجدول (الصفحة بتتبني كل ساعة)
  const next = nextSlot(await recordings.imamate().catch(() => []), new Date());
  const base = l.t("مواعيد إمامة الشيخ ياسر الدوسري في المسجد الحرام بمكة: الفروض والجمعة والتراويح، مع تنبيه أول ما الصلاة تبدأ وتسجيلاتها كاملة.");
  const at = next && (next.start || next.time);
  const prayer = next && (next.prayer === "jumuah" ? l.t("خطبة وصلاة الجمعة") : l.imamatePrayer(next.prayer));
  const lead = !next
    ? ""
    : at
      ? l.t("الصلاة الجاية: {p}، {d}، {c} بتوقيت مكة.", { p: prayer!, d: l.hijriDayLabel(next.date), c: clock(at, l) })
      : l.t("الصلاة الجاية: {p}، {d}.", { p: prayer!, d: l.hijriDayLabel(next.date) });
  const description = lead ? `${lead} ${base}` : base;
  const meta = pageMeta(params, "/imamate", {
    description,
    openGraph: { title, description, url: `${siteUrl}${l.href("/imamate")}`, images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
  });
  // العنوان كامل من غير «| الشيخ ياسر الدوسري» (الاسم فيه أصلًا)
  return { ...meta, title: { absolute: title } };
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

export default async function ImamatePage(props: { params: Promise<LangParams> }) {
  const params = await props.params;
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
          {latest[0] && <PlayLatest recording={latest[0]} />}
        </header>

        {/* أهم حاجة في الصفحة: التنبيه أول ما الصلاة تبدأ، بعرض الصفحة كلها فوق الجدول */}
        <ImamateAlerts />


        <section aria-labelledby="schedule-title" className="flex flex-col gap-4">
          <h2 id="schedule-title" className="px-1 font-display text-2xl font-bold text-gold-soft">
            
            {t("المواعيد القادمة")}
          </h2>
          {days.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">
              
              {t("لا توجد إمامة معلنة حاليًا، ويُعلن الجدول أسبوعيًا. اشترك في التقويم ليصلك الموعد فور إعلانه.")}
            </p>
          ) : (
            // كروت أيام في شبكة بدل صف بعرض الصفحة: الأسبوع كله في صف واحد على الشاشة الكبيرة، وعمودين على الموبايل
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
              {days.map(([date, list]) => {
                const label = hijriDayLabel(date);
                const cut = label.search(/[،,]/);
                const weekday = cut > 0 ? label.slice(0, cut) : label;
                const rest = cut > 0 ? label.slice(cut + 1).trim() : "";
                return (
                  <li
                    key={date}
                    aria-current={date === today ? "date" : undefined}
                    className={`flex flex-col gap-2 rounded-2xl border p-3 ${date === today ? "border-gold/40 bg-gold/5" : "border-line"}`}
                  >
                    <div className="flex flex-col">
                      <span className="flex items-center justify-between gap-2 font-semibold">
                        {weekday}
                        {date === today && <span className="text-xs font-medium text-gold">{t("اليوم")}</span>}
                      </span>
                      {rest && <span className="text-xs text-muted">{rest}</span>}
                    </div>
                    <ul className="flex flex-col gap-1.5">
                      {list.map((s) => (
                        <li
                          key={s.id}
                          className={`flex flex-wrap items-baseline gap-x-1.5 rounded-xl px-2.5 py-1.5 text-sm ${s.backup ? "border border-dashed border-line-strong opacity-75" : "bg-fg/5"}`}
                        >
                          <span className={`font-semibold ${s.backup ? "text-muted" : "text-gold-soft"}`}>
                            {s.prayer === "jumuah" ? t("خطبة وصلاة الجمعة") : imamatePrayer(s.prayer)}
                          </span>
                          {s.backup && <span className="text-muted">{t("(احتياطي)")}</span>}
                          {s.part && <span className="text-muted">({t(NIGHT_PART_LABELS[s.part])})</span>}
                          {s.start && <span className="text-xs text-muted">{t("الأذان")} {clock(s.start, l)}</span>}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="subscribe-title" className="glass-card flex flex-col gap-4 rounded-3xl p-5 sm:p-6">
          <div className="flex flex-col gap-1">
            <h2 id="subscribe-title" className="font-display text-2xl font-bold text-gold-soft">
              
              {t("اشترك في التقويم")}
            </h2>
            <p className="leading-7 text-muted">
              
              {t("اشترك مرة واحدة، وكل موعد جديد يُعلَن ينزل في تقويم جوالك تلقائيًا، مع تنبيه قبل الصلاة بنصف ساعة.")}
            </p>
          </div>
          <CalendarButtons google={google} webcal={webcal} feed={feed} />
          <p className="text-sm leading-6 text-muted">
            
            {t("تطبيق آخر؟ أضف هذا الرابط كتقويم بالاشتراك:")}{" "}
            <span dir="ltr" className="select-all break-all font-mono text-[13px] text-text">
              {feed}
            </span>
          </p>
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