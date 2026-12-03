import { dailyFor, loadDailyData } from "@/lib/admin/daily";
import { recordings } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import { addDays, hijriDayLabel, makkahToday } from "@/lib/imamate";
import { card, PageHeader, Tag, type Tone } from "../../ui";
import { DailyAddButton, DailyPeriodButton, DailyPeriodRemove, DailyRemove, DailyUnpin } from "./controls";

const SOURCE: Record<"pinned" | "period" | "pool", [string, Tone]> = {
  pinned: ["مثبّتة", "gold"],
  period: ["من فترة", "green"],
  pool: ["من القائمة العامة", "grey"],
};
const ar = (n: number) => n.toLocaleString("ar-EG");
const shortDate = (d: string) => new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export default async function AdminDailyPage() {
  const [doc, lists] = await Promise.all([loadDailyData(), Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug }).catch(() => [])))]);
  const byId = new Map(lists.flat().map((r) => [r.id, r]));
  const { pool, pinned: pinnedMap } = doc;
  const periods = doc.periods ?? [];
  const pinned = Object.entries(pinnedMap).sort(([a], [b]) => a.localeCompare(b));
  const today = makkahToday(new Date());
  const activePeriods = periods.filter((p) => p.to >= today);
  const pastPeriods = periods.filter((p) => p.to < today);
  // معاينة الأسبوعين الجايين
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((d) => [d, dailyFor(d, { pinned: pinnedMap, periods: periods.map((p) => ({ ...p, items: p.ids })), pool })] as const);
  // التلاوات اللي ممكن تتختار (للبحث بالاسم في النوافذ)
  const options = lists
    .flat()
    .map((r) => ({ id: r.id, title: [r.title || r.prayerLabel, r.subtitle].filter(Boolean).join(" · "), url: `/${r.category}/${r.id}` }));

  const Rec = ({ id }: { id: string }) => {
    const r = byId.get(id);
    return r ? (
      <a href={`/${r.category}/${r.id}`} target="_blank" rel="noreferrer" className="truncate hover:text-gold-soft" title={r.subtitle}>
        {r.title || r.prayerLabel}
      </a>
    ) : (
      <span className="truncate text-[#F0A49E]">{id} (مبقتش موجودة)</span>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="تلاوة اليوم" sub="تلاوة واحدة في أول الرئيسية كل يوم، وبتتغيّر لوحدها مع يوم مكة.">
        <DailyPeriodButton today={today} options={options} />
        <DailyAddButton options={options} />
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-start">
        <section className={`${card} flex flex-col gap-1 p-4 sm:p-5`}>
          <h2 className="mb-2 px-1 text-lg font-bold">الأسبوعين الجايين</h2>
          {days.map(([d, pick]) => (
            <div
              key={d}
              className={`grid grid-cols-[minmax(0,130px)_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${d === today ? "bg-gold/[.08] shadow-[inset_0_0_0_1px_rgb(var(--c-gold)/.4)]" : ""}`}
            >
              <span className="flex flex-col">
                <b className="text-[13px]">{d === today ? "النهارده" : hijriDayLabel(d).split("،")[0]}</b>
                <span className="text-xs text-muted">{hijriDayLabel(d).split("،")[1]?.replace(" هـ", "").trim() ?? shortDate(d)}</span>
              </span>
              {pick ? <Rec id={pick.item} /> : <span className="text-muted">— (هيظهر «أُضيف حديثًا»)</span>}
              {pick && <Tag tone={SOURCE[pick.source][1]}>{SOURCE[pick.source][0]}</Tag>}
            </div>
          ))}
        </section>

        <div className="flex flex-col gap-4">
          <section className={`${card} flex flex-col gap-3 p-5`}>
            <h2 className="text-base font-bold">الموقع بيختار بالترتيب ده</h2>
            <p className="flex items-start gap-2.5 text-[13px] text-muted">
              <Tag tone="gold">١ مثبّتة</Tag> تلاوة على يوم بعينه، زي يوم عرفة.
            </p>
            <p className="flex items-start gap-2.5 text-[13px] text-muted">
              <Tag tone="green">٢ فترة</Tag> مجموعة تلاوات بتتلف بالدور في مدة معيّنة.
            </p>
            <p className="flex items-start gap-2.5 text-[13px] text-muted">
              <Tag tone="grey">٣ القائمة</Tag> غير كدا، واحدة من القائمة العامة.
            </p>
          </section>

          <section className={`${card} flex flex-col gap-2 p-5`}>
            <h2 className="flex justify-between text-base font-bold">
              الفترات <span className="text-sm font-normal text-muted">{ar(activePeriods.length)}</span>
            </h2>
            {activePeriods.length === 0 && <p className="text-[13px] text-muted">مفيش فترات شغالة.</p>}
            {activePeriods.map((p) => (
              <details key={p.id} className="rounded-xl bg-ink/60 px-3 py-2.5 text-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                  <span className="flex flex-col">
                    <b className="text-[13px]">
                      {shortDate(p.from)} – {shortDate(p.to)} {p.from <= today && <span className="text-xs font-normal text-[#8FD9B0]">● شغّالة</span>}
                    </b>
                    <span className="text-xs text-muted">{ar(p.ids.length)} تلاوات بالدور</span>
                  </span>
                  <DailyPeriodRemove id={p.id} />
                </summary>
                <ol className="mt-2 flex list-decimal flex-col gap-1 ps-5 text-[13px] text-muted">
                  {p.ids.map((id) => (
                    <li key={id}>
                      <Rec id={id} />
                    </li>
                  ))}
                </ol>
              </details>
            ))}
            {pastPeriods.length > 0 && (
              <details className="text-xs text-muted">
                <summary className="cursor-pointer">فترات خلصت ({ar(pastPeriods.length)})</summary>
                <ul className="mt-2 flex flex-col gap-1">
                  {pastPeriods.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      {shortDate(p.from)} – {shortDate(p.to)} · {ar(p.ids.length)} تلاوات
                      <DailyPeriodRemove id={p.id} />
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          {pinned.length > 0 && (
            <section className={`${card} flex flex-col gap-1 p-5`}>
              <h2 className="mb-1 text-base font-bold">مثبّتة على يوم</h2>
              {pinned.map(([d, id]) => (
                <div key={d} className={`flex items-center justify-between gap-2 py-1.5 text-[13px] ${d < today ? "opacity-50" : ""}`}>
                  <span className="flex min-w-0 flex-col">
                    <b>{hijriDayLabel(d)}</b>
                    <Rec id={id} />
                  </span>
                  <DailyUnpin date={d} />
                </div>
              ))}
            </section>
          )}

          <details className={`${card} p-5`}>
            <summary className="flex cursor-pointer list-none items-center justify-between">
              <span className="flex flex-col">
                <b className="text-base">القائمة العامة</b>
                <span className="text-[13px] text-muted">{ar(pool.length)} تلاوة · دوس عشان تشوفها</span>
              </span>
              <span className="text-muted">▾</span>
            </summary>
            <ul className="mt-3 flex max-h-96 flex-col overflow-y-auto">
              {pool.map((id) => (
                <li key={id} className="flex items-center justify-between gap-2 border-b border-line/50 py-1.5 text-[13px] last:border-0">
                  <Rec id={id} />
                  <DailyRemove id={id} />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">تضيف للقائمة من «التسجيلات» بزرار «+ تلاوة اليوم»، أو من «+ ثبّت تلاوة» من غير يوم.</p>
          </details>
        </div>
      </div>
    </div>
  );
}
