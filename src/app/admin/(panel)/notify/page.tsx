import { loadCatalog, fromEntry } from "@/lib/admin/catalog";
import { normalizeRecording } from "@/lib/labels";
import { countSubscriptionsByLang, countWirdReminders, pushHistory } from "@/lib/push/server";
import { toArabicDigits } from "@/lib/format";
import { card, PageHeader, Stat } from "../../ui";
import { NotifyForm, type RecOption } from "./NotifyForm";
import { RadioAutoForm } from "./RadioAutoForm";
import { RADIO_SLOTS, loadRadioAuto } from "@/lib/push/radio";

// الإرسال لكل المشتركين ممكن ياخد وقت
export const maxDuration = 60;

const ago = (iso: string) => {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 60) return `من ${toArabicDigits(Math.max(1, min))} دقيقة`;
  const h = Math.round(min / 60);
  if (h < 24) return `من ${toArabicDigits(h)} ساعة`;
  return `من ${toArabicDigits(Math.round(h / 24))} يوم`;
};

export default async function AdminNotifyPage(
  props: { searchParams: Promise<{ id?: string; title?: string; body?: string; url?: string }> }
) {
  const searchParams = await props.searchParams;
  const [subs, wird, history, catalog, radio] = await Promise.all([
    countSubscriptionsByLang().catch(() => ({ ar: 0, en: 0 })),
    countWirdReminders().catch(() => 0),
    pushHistory().catch(() => []),
    loadCatalog(),
    loadRadioAuto(),
  ]);
  // التلاوات الظاهرة، الأحدث الأول: الإشعار عن تلاوة بيتملا منها بالعربي والإنجليزي
  const recs: RecOption[] = Object.entries(catalog?.items ?? {})
    .filter(([, e]) => !e.hidden)
    .sort(([, a], [, b]) => (b.addedAt ?? "").localeCompare(a.addedAt ?? ""))
    .slice(0, 400)
    .map(([id, e]) => {
      const r = normalizeRecording(fromEntry(id, e));
      return { id: r.id, title: r.title || r.prayerLabel || id, titleEn: r.titleEn, url: `/${r.category}/${r.id}` };
    });
  const total = subs.ar + subs.en;
  const last = history[0];
  const recent = last && Date.now() - Date.parse(last.at) < 20 * 3600_000;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="الإشعارات" sub="إشعار لكل اللي فعّلوا الإشعارات على أجهزتهم، وكل واحد بيوصله بلغة الموقع اللي اشترك منه. واحد في اليوم بالكتير عشان محدش يقفلها." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={toArabicDigits(total)} label="مشترك" />
        <Stat value={`${toArabicDigits(subs.ar)} · ${toArabicDigits(subs.en)}`} label="عربي · English" hint="اللي اشتركوا قبل كده بيتحسبوا عربي لحد ما يفتحوا الموقع" />
        <Stat value={toArabicDigits(wird)} label="مشترك في تذكير الورد" />
        <Stat value={last ? ago(last.at) : "—"} label="آخر إشعار" hint={recent ? "استنّى لبكرة لو تقدر" : undefined} tone={recent ? "gold" : undefined} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] xl:items-start">
        <div className="flex flex-col gap-4">
          <NotifyForm recs={recs} total={total} preset={searchParams} />
          <RadioAutoForm
            enabled={radio.enabled}
            every={radio.every}
            slots={[RADIO_SLOTS.morning, RADIO_SLOTS.afternoon, RADIO_SLOTS.night]}
          />
        </div>
        <section className={`${card} flex flex-col gap-2 p-5`}>
          <h2 className="text-lg font-bold">اللي اتبعت قبل كده</h2>
          {history.length === 0 ? (
            <p className="text-sm text-muted">السجل بيبدأ من أول إشعار يتبعت بعد التحديث ده.</p>
          ) : (
            <ul className="flex flex-col">
              {history.slice(0, 12).map((h) => (
                <li key={h.at} className="flex items-start justify-between gap-3 border-b border-line/60 py-2.5 text-sm last:border-0">
                  <span className="flex min-w-0 flex-col">
                    <b className="truncate font-medium">{h.title}</b>
                    <span className="truncate text-xs text-muted">{h.body}</span>
                  </span>
                  <span className="shrink-0 text-end text-xs text-muted">
                    {ago(h.at)}
                    <br />
                    وصل لـ {toArabicDigits(h.sent)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
