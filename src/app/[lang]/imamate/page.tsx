import { LatestPrayerCard } from "@/components/LatestPrayerCard";
import type { Metadata } from "next";
import { recordings } from "@/lib/api";
import { NIGHT_PART_LABELS, makkahToday, nextSlot } from "@/lib/imamate";
import { pageL, pageMeta, type LangParams } from "@/lib/i18n/server";
import type { L } from "@/lib/i18n";
import { siteUrl } from "@/lib/site";
import type { ImamateSlot } from "@/types";
import { ImamateAlerts } from "@/components/ImamateAlerts";
import { CalendarButtons, CopyFeed } from "@/components/CalendarButtons";
import { RecordingList } from "@/components/RecordingList";
import { newestPrayed } from "@/lib/sort";

/** عدد آخر الصلوات اللي بتظهر تحت الجدول (٤ + «عرض الكل» = صف واحد على الشاشة الكبيرة) */
const LATEST = 5;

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
  const next = nextSlot(slots, new Date());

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

        {days.length > 0 ? (
          <>
            {/* فيه جدول: الصلاة القادمة الأول وبخط كبير، وجنبها آخر صلاة لو فاتتك */}
            {next && (
              <section aria-labelledby="next-title" className="glass-card grid items-center gap-5 rounded-3xl border border-gold/30 p-5 sm:p-7 lg:grid-cols-[1fr_minmax(0,26rem)]">
                <div className="flex flex-col gap-2">
                  <span className="inline-flex items-center gap-2 self-start rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-gold">
                    <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold" />
                    {next.date === today ? t("الصلاة القادمة · اليوم") : t("الصلاة القادمة")}
                  </span>
                  <h2 id="next-title" className="font-display text-4xl font-bold leading-tight text-gold-soft sm:text-5xl">
                    {next.prayer === "jumuah" ? t("خطبة وصلاة الجمعة") : imamatePrayer(next.prayer)}
                  </h2>
                  <p className="text-lg leading-8">
                    {hijriDayLabel(next.date)}
                    {(next.start || next.time) && (
                      <span className="text-muted">
                        {" · "}
                        {t("الأذان")} {clock((next.start || next.time)!, l)} {t("بتوقيت مكة")}
                      </span>
                    )}
                  </p>
                </div>
                {latest[0] && <LatestPrayerCard recording={latest[0]} label={t("فاتتك آخر صلاة؟ اسمعها")} />}
              </section>
            )}

            <ImamateAlerts />

            <section aria-labelledby="schedule-title" className="flex flex-col gap-4">
              <h2 id="schedule-title" className="px-1 font-display text-2xl font-bold text-gold-soft">
                {t("المواعيد القادمة")}
              </h2>
              {/* كروت أيام في شبكة: الأسبوع كله في صف واحد على الشاشة الكبيرة، وعمودين على الموبايل */}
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
                            className={`flex flex-wrap items-baseline gap-x-1.5 rounded-xl px-2.5 py-1.5 text-sm ${
                              s.backup ? "border border-dashed border-line-strong opacity-75" : s.id === next?.id ? "bg-gold/15 ring-1 ring-gold/50" : "bg-fg/5"
                            }`}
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
            </section>
          </>
        ) : (
          <>
            {/* مفيش جدول: الشيخ مش بيؤم الفترة دي. الصفحة بتقول كده بوضوح، وأهم حاجة فيها آخر صلاة أمّها */}
            <section aria-labelledby="away-title" className="glass-card flex flex-col items-center gap-5 rounded-3xl border border-gold/25 px-5 py-8 text-center sm:px-10 sm:py-12">
              <span aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-gold/12 text-gold ring-1 ring-gold/30">
                <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 21V11a8 8 0 0 1 16 0v10" />
                  <path d="M9 21v-5a3 3 0 0 1 6 0v5" />
                  <path d="M2.5 21h19M12 3V1.5" />
                </svg>
              </span>
              <div className="flex max-w-xl flex-col gap-2">
                <h2 id="away-title" className="font-display text-3xl font-bold leading-tight text-gold-soft sm:text-4xl">
                  {t("الشيخ ليس في جدول الإمامة حاليًا")}
                </h2>
                <p className="text-lg leading-8 text-muted">
                  {t("لا توجد مواعيد إمامة معلنة للشيخ في المسجد الحرام هذه الفترة، وسنضيفها هنا فور إعلانها. وحتى ذلك الحين، استمع إلى آخر صلاة أمّها.")}
                </p>
              </div>
              {latest[0] && (
                <div className="w-full max-w-lg">
                  <LatestPrayerCard recording={latest[0]} label={t("آخر صلاة أمّها الشيخ")} />
                </div>
              )}
            </section>

            <ImamateAlerts away />
          </>
        )}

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
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-sm leading-6 text-muted">{t("تطبيق آخر؟ أضف هذا الرابط كتقويم بالاشتراك:")}</p>
            <CopyFeed feed={feed} />
          </div>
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
              items={latest.slice(1)}
              mobileRows
              more={{ href: "/fard", label: t("عرض كل {x}", { x: t("الفروض") }), remaining: Math.max(0, fard.length - latest.length) }}
            />
          </section>
        )}
      </div>
    </>
  );
}