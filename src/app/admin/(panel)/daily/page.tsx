import { dailyFor, loadDailyData } from "@/lib/admin/daily";
import { recordings } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import { addDays, hijriDayLabel, makkahToday } from "@/lib/imamate";
import { DailyAdd, DailyPeriodAdd, DailyPeriodRemove, DailyRemove, DailyUnpin } from "./controls";

const SOURCE_LABEL = { pinned: "مثبّتة", period: "من فترة", pool: "من القائمة" } as const;
const SOURCE_CLASS = {
  pinned: "bg-accent/15 text-accent dark:text-gold",
  period: "bg-[#2FA36B]/15 text-[#2FA36B]",
  pool: "bg-fg/10 text-muted",
} as const;

export default async function AdminDailyPage() {
  const [doc, lists] = await Promise.all([loadDailyData(), Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug }).catch(() => [])))]);
  const byId = new Map(lists.flat().map((r) => [r.id, r]));
  const name = (id: string) => {
    const r = byId.get(id);
    return r ? [r.title || r.prayerLabel, r.subtitle].filter(Boolean).join(" · ") : `${id} (غير موجود حاليًا)`;
  };
  const href = (id: string) => {
    const r = byId.get(id);
    return r ? `/${r.category}/${r.id}` : undefined;
  };
  const { pool, pinned: pinnedMap } = doc;
  const periods = doc.periods ?? [];
  const pinned = Object.entries(pinnedMap).sort(([a], [b]) => a.localeCompare(b));
  const today = makkahToday(new Date());
  const activePeriods = periods.filter((p) => p.to >= today);
  const pastPeriods = periods.filter((p) => p.to < today);
  // معاينة الأسبوعين الجايين
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((d) => [d, dailyFor(d, { pinned: pinnedMap, periods: periods.map((p) => ({ ...p, items: p.ids })), pool })] as const);
  const dateLabel = (d: string) => `${hijriDayLabel(d)} (${d})`;

  const Rec = ({ id }: { id: string }) => {
    const h = href(id);
    return h ? (
      <a href={h} target="_blank" rel="noreferrer" className="hover:text-gold-soft hover:underline">
        {name(id)}
      </a>
    ) : (
      <span className="text-[#E5636B]">{name(id)}</span>
    );
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-4xl font-bold">تلاوة اليوم</h1>
        <p className="text-muted">تلاوة واحدة بتظهر في أول الرئيسية كل يوم، وبتتغير لوحدها مع اليوم (بتوقيت مكة). الموقع بيختارها بالترتيب ده:</p>
        <ol className="flex flex-col gap-1.5 text-sm">
          <li>
            <span className={`me-2 rounded-full px-2.5 py-0.5 text-xs font-semibold ${SOURCE_CLASS.pinned}`}>١. مثبّتة</span>
            لو فيه تلاوة مثبّتة على اليوم ده بالظبط، هي اللي بتظهر.
          </li>
          <li>
            <span className={`me-2 rounded-full px-2.5 py-0.5 text-xs font-semibold ${SOURCE_CLASS.period}`}>٢. فترة</span>
            لو اليوم جوه فترة، بتظهر تلاوات الفترة بالدور: أول يوم الأولى، تاني يوم التانية… ولما تخلص بترجع للأولى.
          </li>
          <li>
            <span className={`me-2 rounded-full px-2.5 py-0.5 text-xs font-semibold ${SOURCE_CLASS.pool}`}>٣. القائمة العامة</span>
            غير كده، الموقع بيختار واحدة من القائمة العامة. لو كل حاجة فاضية، الرئيسية بتعرض «أُضيف حديثًا».
          </li>
        </ol>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-bold text-gold-soft">الأسبوعين الجايين</h2>
        <ul className="flex flex-col gap-2">
          {days.map(([d, pick]) => (
            <li key={d} className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 text-sm ${d === today ? "border-gold/50 bg-gold/5" : "border-line"}`}>
              <span className="font-semibold">{d === today ? `النهارده · ${hijriDayLabel(d)}` : hijriDayLabel(d)}</span>
              {pick ? (
                <span className="flex flex-wrap items-center gap-2 text-muted">
                  <Rec id={pick.item} />
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${SOURCE_CLASS[pick.source]}`}>{SOURCE_LABEL[pick.source]}</span>
                </span>
              ) : (
                <span className="text-muted">— (هيظهر «أُضيف حديثًا»)</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <DailyPeriodAdd today={today} />

      {activePeriods.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-bold text-gold-soft">الفترات</h2>
          <ul className="flex flex-col gap-2">
            {activePeriods.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 rounded-2xl border border-line p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    من {dateLabel(p.from)} لحد {dateLabel(p.to)}
                    {p.from <= today && <span className="ms-2 text-xs text-[#2FA36B]">● شغّالة دلوقتي</span>}
                  </span>
                  <DailyPeriodRemove id={p.id} />
                </div>
                <ol className="list-decimal ps-6 text-muted">
                  {p.ids.map((id) => (
                    <li key={id}>
                      <Rec id={id} />
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DailyAdd />

      {pinned.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-bold text-gold-soft">التلاوات المثبّتة على يوم</h2>
          <ul className="flex flex-col gap-2">
            {pinned.map(([d, id]) => (
              <li key={d} className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line p-3 text-sm ${d < today ? "opacity-60" : ""}`}>
                <span>
                  <span className="font-semibold">{dateLabel(d)}</span> · <Rec id={id} />
                </span>
                <DailyUnpin date={d} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-bold text-gold-soft">القائمة العامة ({pool.length})</h2>
        {pool.length === 0 ? (
          <p className="text-muted">فاضية.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pool.map((id) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line p-3 text-sm">
                <Rec id={id} />
                <DailyRemove id={id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {pastPeriods.length > 0 && (
        <details className="text-sm text-muted">
          <summary className="cursor-pointer">فترات خلصت ({pastPeriods.length})</summary>
          <ul className="mt-3 flex flex-col gap-2">
            {pastPeriods.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line p-3">
                <span>
                  {dateLabel(p.from)} ← {dateLabel(p.to)} · {p.ids.length} تلاوات
                </span>
                <DailyPeriodRemove id={p.id} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
