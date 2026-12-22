import Link from "next/link";
import { loadStats, type Ranked, type StatsReport } from "@/lib/stats/read";
import { loadLibrary, type LibrarySummary } from "@/lib/admin/library";
import { countReports } from "@/lib/admin/reports";
import { countToDownload } from "@/lib/admin/toDownload";
import { listBackups } from "@/lib/admin/backup";
import { countSubscriptions } from "@/lib/push/server";
import { loadSeasonMode } from "@/lib/admin/seasonStore";
import { seasonAt } from "@/lib/season";
import { recordings } from "@/lib/api";
import { hijriDayLabel, IMAMATE_PRAYER_LABELS, makkahToday } from "@/lib/imamate";
import { toArabicDigits } from "@/lib/format";
import { btnPri, card, chip } from "../ui";
import { LibraryCard } from "./LibraryCard";

export const dynamic = "force-dynamic";
// الإحصائيات والكتالوج ويوتيوب مع بعض ممكن ياخدوا ثواني
export const maxDuration = 60;

const RANGES = [
  { days: 1, label: "النهارده" },
  { days: 7, label: "٧ أيام" },
  { days: 30, label: "٣٠ يوم" },
  { days: 90, label: "٩٠ يوم" },
];

const EVENT_LABELS: [string, string][] = [
  ["share", "مشاركة تلاوة"],
  ["clip_share", "مشاركة مقطع"],
  ["clip_download", "تحميل مقطع"],
  ["save_offline", "حفظ للاستماع بدون إنترنت"],
  ["install", "تثبيت الموقع كتطبيق"],
  ["push_subscribe", "اشتراك في الإشعارات"],
  ["follow_ig", "فتح إنستجرام من المقتطفات"],
  ["follow_wa", "فتح قناة الواتساب من المقتطفات"],
];

/** شرح كل رقم في الصفحة */
const EXPLAIN: [string, string][] = [
  ["متواجدين دلوقتي", "الأجهزة اللي فتحت أي صفحة أو شغّلت حاجة في آخر ٥ دقايق."],
  [
    "الزوار",
    "عدد المتصفحات المختلفة في المدة كلها: كل متصفح بيتحسب مرة واحدة مهما دخل أيام أو غيّر الشبكة (برقم عشوائي بيتعمل في المتصفح، من غير IP ولا أي بيانات شخصية). اللي بيمسح بيانات المتصفح أو بيدخل من التصفح الخفي بيتحسب زائر جديد.",
  ],
  ["الأشخاص", "زي الزوار، بس اللي رابط موبايله باللابتوب (مزامنة الأجهزة) بيتحسب شخص واحد بدل جهازين."],
  ["مرات التشغيل", "كل مرة تلاوة بدأت تشتغل فعلًا. نفس التلاوة لو اتشغلت تاني من غير ما الصفحة تتقفل مش بتتحسب تاني."],
  ["مشاهدات المقتطفات", "كل مرة مقطع ظهر قدام الزائر في صفحة المقتطفات."],
  ["الزوار جايين منين", "الموقع اللي الزائر داس فيه على رابطك (فيسبوك، جوجل، واتساب…). «مباشر» يعني كتب الرابط أو فتحه من رابط محفوظ أو من تطبيق مش بيقول هو مين."],
  ["الدول والأجهزة واللغة", "بتتحسب من كل صفحة اتفتحت، مش من كل زائر. الجهاز بيتعرف من عرض الشاشة."],
  ["التغيير ▲▼", "مقارنة بنفس المدة اللي قبلها (مثلًا آخر ٧ أيام بالـ٧ أيام اللي قبلهم)."],
  ["رجعوا تاني", "من زوار المدة دي، كام واحد كان زار الموقع في المدة اللي قبلها بنفس الطول. ده أهم رقم للولاء: لو بيزيد يبقى الإشعارات و«تلاوة اليوم» والتطبيق شغالين."],
  ["اشتركوا وثبّتوا", "عدد اللي فعّلوا الإشعارات أو ثبّتوا الموقع كتطبيق في المدة، مقسوم على الزوار."],
  ["أنهي مصدر بيجيب ناس بتسمع", "لكل مصدر: عدد الزيارات اللي جت منه، ومتوسط التلاوات اللي اتشغلت في الزيارة. مصدر بيجيب زيارات قليلة بس بتسمع كتير أحسن من مصدر بيجيب ناس بتمشي."],
  ["صفحات الدخول", "أول صفحة الزائر فتحها لما دخل الموقع: دي المحتوى اللي بيجذب ناس جديدة، فاعمل منه مقاطع وانشره."],
];

const n = (v: number) => toArabicDigits(v);
const shortDay = (d: string) => new Intl.DateTimeFormat("ar-EG", { weekday: "short", timeZone: "UTC" }).format(new Date(d));
const dayMonth = (d: string) => new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d));
const when = (d: Date) => d.toLocaleString("ar-EG", { timeZone: "Africa/Cairo", weekday: "long", hour: "numeric", minute: "2-digit" });

/** بيرجّع undefined لو الطلب فشل، عشان الصفحة تكمّل من غيره */
async function safe<T>(p: Promise<T>): Promise<T | undefined> {
  try {
    return await p;
  } catch (e) {
    console.error(e);
    return undefined;
  }
}

export default async function AdminHome(props: { searchParams: Promise<{ r?: string }> }) {
  const searchParams = await props.searchParams;
  const range = RANGES.find((r) => String(r.days) === searchParams.r)?.days ?? 7;
  const today = makkahToday(new Date());
  const [stats, lib, reports, toDownload, backups, subs, slots, season] = await Promise.all([
    safe(loadStats(range)),
    safe(loadLibrary()),
    countReports().catch(() => 0),
    countToDownload().catch(() => 0),
    safe(listBackups("catalog")),
    safe(countSubscriptions()),
    safe(recordings.imamate()),
    safe(loadSeasonMode()),
  ]);
  const seasonNow = season === "auto" || !season ? seasonAt(new Date()) : season;
  const seasonLabel = `${season === "auto" || !season ? "تلقائي" : "يدوي"} · ${seasonNow === "ramadan" ? "رمضان" : seasonNow === "eid" ? "العيد" : "عادي"}`;
  const next = slots?.filter((s) => s.date >= today).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")))[0];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-gold">{hijriDayLabel(today)}</span>
          <h1 className="text-[28px] font-bold leading-tight sm:text-[34px]">أهلًا بيك</h1>
          <p className="text-[15px] text-muted">ده كل اللي بيحصل في الموقع، والحاجات اللي محتاجة منك حاجة. زياراتك وانت في اللوحة مش بتتحسب.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="المدة" className="flex flex-wrap gap-2">
            {RANGES.map((r) => (
              <Link key={r.days} href={`/admin?r=${r.days}`} aria-current={r.days === range ? "page" : undefined} className={chip(r.days === range)}>
                {r.label}
              </Link>
            ))}
          </nav>
          <Link href="/admin/recordings?upload=1" className={btnPri}>
            + رفع تسجيل
          </Link>
        </div>
      </header>

      {stats === undefined && <p className="rounded-2xl border border-[#E5636B]/50 p-4 text-sm">تعذّر الاتصال بقاعدة الإحصائيات دلوقتي. جرّب تاني بعد شوية.</p>}
      {stats === null && <Setup />}

      {stats && (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <Kpi label="متواجدين دلوقتي" value={n(stats.online)} hint="آخر ٥ دقايق" live />
          <Kpi label="الزوار" value={n(stats.totals.visitors)} hint={change(stats.totals.visitors, stats.prevVisitors, range)} />
          <Kpi label="الأشخاص" value={n(stats.totals.people)} hint="الأجهزة المربوطة = شخص" />
          <Kpi label="مرات التشغيل" value={n(stats.totals.plays)} hint="تلاوات بدأت تشتغل" />
          <Kpi label="مشاهدات المقتطفات" value={n(stats.totals.clipViews)} />
        </section>
      )}

      <section className={`grid gap-3 ${stats ? "xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" : ""}`}>
        {stats && <Chart s={stats} range={range} />}
        <Todo reports={reports} toDownload={toDownload} pending={lib?.pending ?? 0} noUpcoming={!!slots && !next} />
      </section>

      {stats && <Growth s={stats} range={range} />}

      {lib && (
        <section className="grid gap-3 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <LibraryCard groups={lib.groups} total={lib.total} />
          <Health lib={lib} />
        </section>
      )}

      {stats && (
        <>
          <section className={`${card} grid gap-6 p-5 sm:p-6 lg:grid-cols-2`}>
            <TopList title="الأكتر سماعًا" items={stats.recordings} />
            <Shares title="الزوار جايين منين" items={stats.referrers} />
          </section>

          <section className="grid gap-3 lg:grid-cols-3">
            <div className={`${card} flex flex-col gap-3 p-5`}>
              <Shares title="الأجهزة" note="من عرض الشاشة" items={stats.devices} />
            </div>
            <div className={`${card} flex flex-col gap-3 p-5`}>
              <Shares title="لغة الموقع" items={stats.langs} />
            </div>
            <div className={`${card} flex flex-col gap-3 p-5`}>
              <Shares title="الدول" items={stats.countries} max={6} />
            </div>
          </section>

          <section className={`${card} flex flex-col gap-4 p-5 sm:p-6`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold">تفاعل الزوار</h2>
              <span className="text-xs text-muted">في {RANGES.find((r) => r.days === range)?.label === "النهارده" ? "النهارده" : `آخر ${RANGES.find((r) => r.days === range)?.label}`}</span>
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {EVENT_LABELS.map(([k, label]) => (
                <div key={k} className="flex flex-col-reverse gap-1 rounded-2xl bg-ink/60 p-3">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="text-2xl font-bold tabular-nums">{n(stats.events[k] ?? 0)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatusItem label="وضع رمضان" value={seasonLabel} href="/admin/season" />
        <StatusItem
          label="الإمامة الجاية"
          value={next ? `${next.prayer === "jumuah" ? "الجمعة" : IMAMATE_PRAYER_LABELS[next.prayer]} ${next.date === today ? "النهارده" : dayMonth(next.date)}${next.backup ? " · احتياطي" : ""}` : "مفيش مواعيد جاية"}
          href="/admin/imamate"
          warn={!next}
        />
        <StatusItem label="آخر نسخة احتياطية للتسجيلات" value={backups?.[0] ? when(backups[0].date) : "لسه مفيش"} href="/admin/backups" />
        <StatusItem label="مشتركين في الإشعارات" value={subs === undefined ? "—" : n(subs)} href="/admin/notify" />
      </section>

      <details className={`${card} p-5 text-sm leading-7`}>
        <summary className="cursor-pointer font-semibold text-gold-soft">الأرقام دي معناها إيه؟</summary>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {EXPLAIN.map(([t, d]) => (
            <div key={t} className="flex flex-col gap-0.5">
              <dt className="font-semibold">{t}</dt>
              <dd className="text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

function change(cur: number, prev: number, range: number): string | undefined {
  if (!prev) return undefined;
  const pct = Math.round(((cur - prev) / prev) * 100);
  const span = range === 1 ? "إمبارح" : `الـ${toArabicDigits(range)} يوم اللي قبلها`;
  if (pct === 0) return `زي ${span}`;
  return `${pct > 0 ? "▲" : "▼"} ${toArabicDigits(Math.abs(pct))}٪ عن ${span}`;
}

function Kpi({ label, value, hint, live }: { label: string; value: string; hint?: string; live?: boolean }) {
  const up = hint?.startsWith("▲");
  const down = hint?.startsWith("▼");
  return (
    <div className={`${card} flex flex-col gap-1 p-4 sm:p-5`}>
      <span className="flex items-center gap-2 text-[13px] text-muted">
        {live && <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-[#6FCF97]" />}
        {label}
      </span>
      <b className="text-[30px] font-bold leading-tight tabular-nums sm:text-[34px]">{value}</b>
      {hint && <span className={`text-xs ${up ? "text-[#8FD9B0]" : down ? "text-[#F0A49E]" : "text-muted"}`}>{hint}</span>}
    </div>
  );
}

/** خطين: الزوار (متصل) ومرات التشغيل (متقطع)، كل واحد بمقياسه. التفاصيل بتظهر لما تقف على اليوم */
function Chart({ s, range }: { s: StatsReport; range: number }) {
  const W = 600;
  const H = 180;
  // الأيام اللي قبل ما الإحصائيات تبدأ مالهاش بيانات أصلًا، فمش بنرسمها كأنها صفر
  const first = Math.max(0, s.days.findIndex((_, i) => s.visitors[i] > 0 || s.plays[i] > 0));
  const days = s.days.slice(first);
  const visitors = s.visitors.slice(first);
  const plays = s.plays.slice(first);
  const count = days.length;
  if (range === 1 || count < 2) {
    return (
      <section className={`${card} flex flex-col justify-center gap-2 p-6`}>
        <h2 className="text-lg font-bold">النهارده لحد دلوقتي</h2>
        <p className="text-sm text-muted">
          {n(s.totals.visitors)} زائر فتحوا {n(s.totals.pageviews)} صفحة وشغّلوا {n(s.totals.plays)} تلاوة. اختار «٧ أيام» أو أكتر علشان تشوف الرسم.
        </p>
      </section>
    );
  }
  const vMax = Math.max(1, ...visitors);
  const pMax = Math.max(1, ...plays);
  const last = count - 1;
  // الأقدم على اليمين زي اتجاه القراءة
  const x = (i: number) => W - (i / last) * W;
  const y = (v: number, max: number) => H - (v / max) * (H - 10);
  const pt = (i: number, v: number, max: number) => `${x(i).toFixed(1)},${y(v, max).toFixed(1)}`;
  // النهارده لسه ماخلصش، فبنرسمه حتة باهتة لوحدها علشان النزلة متتفهمش غلط
  const done = (vals: number[], max: number) => vals.slice(0, last).map((v, i) => `${i ? "L" : "M"}${pt(i, v, max)}`).join(" ");
  const today = (vals: number[], max: number) => `M${pt(last - 1, vals[last - 1], max)} L${pt(last, vals[last], max)}`;
  const area = `${done(visitors, vMax)} L${x(last - 1)},${H} L${x(0)},${H} Z`;
  const ticks = [...new Set([0, Math.floor(last / 2), last])];
  const half = 50 / last;
  return (
    <section className={`${card} flex flex-col gap-4 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-lg font-bold">الزوار في آخر {toArabicDigits(range)} يوم</h2>
          {first > 0 && <span className="text-xs text-muted">الإحصائيات بدأت يوم {dayMonth(days[0])}</span>}
        </div>
        <span className="flex gap-4 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-gold" /> زوار
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-4 border-t-2 border-dashed border-[#6FA88E]" /> مرات التشغيل
          </span>
        </span>
      </div>
      <div className="relative h-44" role="img" aria-label={`الزوار في اليوم: ${days.map((d, i) => `${dayMonth(d)} ${visitors[i]}`).join("، ")}`}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient id="vis-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#CDAA62" stopOpacity=".25" />
              <stop offset="1" stopColor="#CDAA62" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="rgb(255 255 255 / .06)" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={area} fill="url(#vis-fill)" />
          <path d={done(plays, pMax)} fill="none" stroke="#6FA88E" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
          <path d={today(plays, pMax)} fill="none" stroke="#6FA88E" strokeOpacity=".4" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
          <path d={done(visitors, vMax)} fill="none" stroke="#CDAA62" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={today(visitors, vMax)} fill="none" stroke="#CDAA62" strokeOpacity=".4" strokeWidth="2.5" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
        </svg>
        {/* عمود لكل يوم، مركزه فوق نقطته بالظبط (الأقدم يمين زي الخط) */}
        <div className="absolute inset-y-0 flex" style={{ left: `-${half}%`, right: `-${half}%` }}>
          {days.map((d, i) => (
            <div key={d} className="group relative flex-1">
              <div className="absolute inset-y-0 start-1/2 hidden w-px bg-gold/40 group-hover:block" />
              <div className="pointer-events-none absolute -top-2 start-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-float group-hover:block rtl:translate-x-1/2">
                <div className="text-muted">{i === last ? "النهارده (لحد دلوقتي)" : dayMonth(d)}</div>
                <div className="font-semibold tabular-nums">{n(visitors[i])} زائر</div>
                <div className="tabular-nums text-muted">{n(plays[i])} تشغيل</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-between text-xs text-muted">
        {ticks.map((t) => (
          <span key={t}>{t === last ? "النهارده" : range <= 7 ? shortDay(days[t]) : dayMonth(days[t])}</span>
        ))}
      </div>
    </section>
  );
}

/** نسبة مئوية: رقم عشري واحد لو أقل من ١٠٪ */
const pct = (a: number, b: number) => {
  if (!b) return "—";
  const v = (a / b) * 100;
  return `${(v < 10 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString("ar-EG")}٪`;
};

/** أول يوم المدتين (الحالية واللي قبلها) يبقوا بعد بداية الرقم الثابت */
function readyOn(since: string, range: number): string {
  const d = new Date(`${since}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + range * 2 - 1);
  return d.toLocaleDateString("ar-EG", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** أرقام النمو: الناس بترجع؟ بتشترك؟ وأنهي مصدر بيجيب ناس بتسمع؟ */
function Growth({ s, range }: { s: StatsReport; range: number }) {
  const v = s.totals.visitors;
  const span = range === 1 ? "إمبارح" : `الـ${toArabicDigits(range)} يوم اللي قبلها`;
  const perVisitor = v ? Math.round((s.totals.plays / v) * 10) / 10 : 0;
  const shares = (s.events.share ?? 0) + (s.events.clip_share ?? 0);
  const tiles: { label: string; value: string; hint: string }[] = [
    s.returning === null
      ? { label: "رجعوا تاني", value: "لسه", hint: `بيتحسب على المدة دي من ${readyOn(s.returningFrom, range)}` }
      : { label: "رجعوا تاني", value: pct(s.returning, v), hint: `من الزوار كانوا هنا ${span}` },
    { label: "اشتركوا في الإشعارات", value: pct(s.events.push_subscribe ?? 0, v), hint: `${toArabicDigits(s.events.push_subscribe ?? 0)} من ${toArabicDigits(v)} زائر` },
    { label: "ثبّتوا الموقع", value: pct(s.events.install ?? 0, v), hint: `${toArabicDigits(s.events.install ?? 0)} تثبيت كتطبيق` },
    { label: "تشغيل لكل زائر", value: perVisitor.toLocaleString("ar-EG"), hint: `ومشاركة لكل ${shares ? toArabicDigits(Math.round(s.totals.plays / shares)) : "—"} تشغيل` },
  ];
  const maxRate = Math.max(0.01, ...s.sources.map((x) => (x.visits ? x.plays / x.visits : 0)));
  const anyPlays = s.sources.some((x) => x.plays > 0);
  return (
    <section className={`${card} flex flex-col gap-5 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">النمو</h2>
        <span className="text-xs text-muted">النِسب مش بتتأثر بعدد الزوار: لو اتحسنت يبقى الموقع نفسه بقى يقنع أكتر</span>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col-reverse gap-1 rounded-2xl bg-ink/60 p-4">
            <dd className="text-xs text-muted">{t.hint}</dd>
            <dd className="text-[28px] font-bold leading-tight tabular-nums">{t.value}</dd>
            <dt className="text-[13px] text-[#C9D2CD]">{t.label}</dt>
          </div>
        ))}
      </dl>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <b className="text-[15px]">أنهي مصدر بيجيب ناس بتسمع؟</b>
            <span className="text-xs text-muted">
              {anyPlays ? "التشغيل لكل زيارة جاية من المصدر ده" : "الزيارات والتشغيل حسب المصدر بيبدأوا يتجمعوا من يوم التحديث ده"}
            </span>
          </div>
          {s.sources.length === 0 ? (
            <p className="text-sm text-muted">لسه مفيش بيانات في المدة دي.</p>
          ) : (
            <table className="admin-table">
              <thead>
                <tr>
                  <th>المصدر</th>
                  <th>زيارات</th>
                  <th>تشغيل لكل زيارة</th>
                </tr>
              </thead>
              <tbody>
                {s.sources.map((x) => {
                  const rate = x.visits ? x.plays / x.visits : 0;
                  return (
                    <tr key={x.key}>
                      <td className="max-w-[180px] truncate">{x.label}</td>
                      <td className="tabular-nums">{toArabicDigits(x.visits)}</td>
                      <td className="w-[45%]">
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 flex-1 rounded-full bg-fg/[.06]">
                            <span className="block h-full rounded-full bg-[#6FA88E]" style={{ width: `${(rate / maxRate) * 100}%` }} />
                          </span>
                          <span className="w-10 text-end text-[13px] tabular-nums">{(Math.round(rate * 10) / 10).toLocaleString("ar-EG")}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex flex-col gap-6">
          <TopList title="الناس بتدخل من أنهي صفحة؟" items={s.landing} />
          <TopList title="اشتركوا في الإشعارات من أنهي صفحة؟" items={s.subscribedFrom} />
        </div>
      </div>
    </section>
  );
}

function Todo({ reports, toDownload, pending, noUpcoming }: { reports: number; toDownload: number; pending: number; noUpcoming: boolean }) {
  const items = [
    reports > 0 && { n: reports, title: reports === 1 ? "بلاغ جديد" : "بلاغات جديدة", sub: "مشاكل بلّغ عنها الزوار في تلاوات", href: "/admin/reports", go: "البلاغات", red: true },
    toDownload > 0 && { n: toDownload, title: "روابط مستنية التحميل", sub: "تلاوات حفظتها من فيسبوك أو يوتيوب", href: "/admin/downloads", go: "للتحميل" },
    pending > 0 && { n: pending, title: pending === 1 ? "تسجيل مستني تصنيف" : "تسجيلات مستنية تصنيف", sub: "نزلت ولسه ملهاش قسم، فمش ظاهرة", href: "/admin/recordings?tab=pending", go: "التسجيلات" },
    noUpcoming && { n: "!", title: "جدول الإمامة خلص", sub: "مفيش مواعيد جاية. لو الجدول الجديد اتعلن ضيفه", href: "/admin/imamate", go: "جدول الإمامة" },
  ].filter(Boolean) as { n: number | string; title: string; sub: string; href: string; go: string; red?: boolean }[];
  return (
    <section className={`${card} flex flex-col gap-2 p-5 sm:p-6`}>
      <h2 className="mb-1 text-lg font-bold">محتاج منك</h2>
      {items.length === 0 ? (
        <p className="flex flex-1 items-center rounded-2xl bg-ink/60 p-4 text-sm text-muted">مفيش حاجة مستنياك دلوقتي ✓</p>
      ) : (
        items.map((it) => (
          <Link key={it.href} href={it.href} className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-ink/60 p-3 transition-colors hover:bg-ink">
            <b
              className={`flex h-12 w-12 items-center justify-center rounded-xl text-lg tabular-nums ${it.red ? "bg-[#E5636B] text-[#fff]" : "bg-gold/[.16] text-gold-soft"}`}
            >
              {typeof it.n === "number" ? n(it.n) : it.n}
            </b>
            <span className="flex min-w-0 flex-col">
              <b className="text-sm font-semibold">{it.title}</b>
              <span className="truncate text-xs text-muted">{it.sub}</span>
            </span>
            <span className="text-xs font-semibold text-gold">{it.go} ›</span>
          </Link>
        ))
      )}
    </section>
  );
}

function Health({ lib }: { lib: LibrarySummary }) {
  const items = [
    { n: lib.pending, label: "غير مصنّف", sub: "مستنية تحديد القسم", href: "/admin/recordings?tab=pending", color: "#E5636B" },
    { n: lib.videoOnly, label: "لسه فيديو بس", sub: "مفيش صوت على الموقع", href: "/admin/status#video-only", color: "#E6B98C" },
    { n: lib.noCover, label: "من غير غلاف", sub: "بيظهر بالغلاف المولّد", href: "/admin/recordings?cat=nocover&status=visible", color: "#E6B98C" },
    { n: lib.noSurah, label: "من غير سور", sub: "مش ظاهرة في صفحات السور", href: "/admin/recordings?surah=none&status=visible", color: "#B9C9EA" },
    { n: lib.hidden, label: "مخفي", sub: "مش ظاهر للزوار", href: "/admin/recordings?status=hidden", color: "#5E6E66" },
  ];
  return (
    <section className={`${card} flex flex-col gap-3 p-5 sm:p-6`}>
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-bold">صحة المكتبة</h2>
        <span className="text-xs text-muted">دوس على أي كارت يفتحلك التسجيلات دي</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {items.map((it) => (
          <Link key={it.label} href={it.href} className="flex flex-col gap-1 rounded-2xl bg-ink/60 p-3 transition-colors hover:bg-ink">
            <span className="flex items-center justify-between text-[13px]">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: it.n ? it.color : "#6FCF97" }} />
                {it.label}
              </span>
              <span className="text-muted">‹</span>
            </span>
            <b className="text-2xl tabular-nums">{n(it.n)}</b>
            <span className="text-xs text-muted">{it.sub}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function TopList({ title, items }: { title: string; items: Ranked[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-bold">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted">لسه مفيش بيانات في المدة دي.</p>
      ) : (
        <ol className="flex flex-col">
          {items.slice(0, 6).map((it, i) => (
            <li key={it.key} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line/60 py-2.5 text-sm last:border-0">
              <span className="text-muted tabular-nums">{n(i + 1)}</span>
              <span className="truncate" title={it.key}>
                {it.label}
              </span>
              <b className="tabular-nums">{n(it.count)}</b>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** نسب مئوية بشريط تحت كل سطر */
function Shares({ title, note, items, max = 5 }: { title: string; note?: string; items: Ranked[]; max?: number }) {
  const total = items.reduce((a, b) => a + b.count, 0);
  const shown = items.length > max ? [...items.slice(0, max - 1), { key: "rest", label: "الباقي", count: items.slice(max - 1).reduce((a, b) => a + b.count, 0) }] : items;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        {note && <span className="text-xs text-muted">{note}</span>}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-muted">لسه مفيش بيانات في المدة دي.</p>
      ) : (
        shown.map((it) => {
          const pct = total ? Math.round((it.count / total) * 100) : 0;
          return (
            <div key={it.key} className="flex flex-col gap-1.5" title={`${it.count}`}>
              <span className="flex justify-between gap-2 text-sm">
                <span className="truncate">{it.label}</span>
                <span className="tabular-nums text-muted">{n(pct)}٪</span>
              </span>
              <span className="h-1.5 rounded-full bg-fg/[.06]">
                <span className="block h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
              </span>
            </div>
          );
        })
      )}
    </div>
  );
}

function StatusItem({ label, value, href, warn }: { label: string; value: string; href: string; warn?: boolean }) {
  return (
    <Link href={href} className={`${card} flex flex-col gap-0.5 px-5 py-4 transition-colors hover:border-line-strong`}>
      <span className="text-xs text-muted">{label}</span>
      <b className={`text-[15px] font-semibold ${warn ? "text-[#E6B98C]" : ""}`}>{value}</b>
    </Link>
  );
}

function Setup() {
  return (
    <section className={`${card} flex flex-col gap-3 p-6 text-[15px] leading-8`}>
      <h2 className="text-xl font-bold">الإحصائيات محتاجة تفعيل مرة واحدة</h2>
      <ol className="list-decimal ps-6">
        <li>
          من Vercel افتح المشروع ← <b>Storage</b> ← <b>Create Database</b> ← اختار <b>Upstash for Redis</b> (الخطة المجانية).
        </li>
        <li>اربطه بالمشروع، وVercel هيضيف المتغيرات KV_REST_API_URL و KV_REST_API_TOKEN لوحده.</li>
        <li>اعمل Redeploy، وارجع للصفحة دي. الأرقام بتبدأ تتجمع من أول زيارة بعدها.</li>
      </ol>
    </section>
  );
}
