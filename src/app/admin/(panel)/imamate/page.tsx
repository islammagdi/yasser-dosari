import Link from "next/link";
import { loadImamateDoc } from "@/lib/admin/imamateStore";
import { imamateFallback } from "@/lib/api/mock";
import { recordings } from "@/lib/api";
import { IMAMATE_PRAYER_LABELS, makkahToday } from "@/lib/imamate";
import { card, chip, PageHeader, Tag } from "../../ui";
import { FridaysEditor } from "./FridaysEditor";
import { WeeksEditor } from "./WeeksEditor";

const dayName = (iso: string, today: string) =>
  iso === today ? "النهارده" : new Intl.DateTimeFormat("ar-EG", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const time12 = (t?: string) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return ` · ${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "ص" : "م"} بتوقيت مكة`;
};

export default async function AdminImamatePage(props: { searchParams: Promise<{ tab?: string }> }) {
  const searchParams = await props.searchParams;
  const tab = searchParams.tab === "fridays" ? "fridays" : "weeks";
  const today = makkahToday(new Date());
  const [doc, slots] = await Promise.all([loadImamateDoc(), recordings.imamate().catch(() => [])]);
  const weeks = doc ? doc.weeks : (await imamateFallback()).weeks;
  const next = slots
    .filter((s) => s.date >= today)
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")))[0];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="جدول الإمامة" sub="الصلوات اللي الشيخ هيؤمها في الحرم، زي إعلان رئاسة الشؤون الدينية. الموقع بيعرضها في الرئيسية وصفحة الجدول." />

      <div className={`${card} flex items-center gap-4 bg-gradient-to-l from-gold/[.10] to-surface p-5`}>
        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-xl text-accent-ink">
          ☾
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xs font-semibold text-gold">الإمامة الجاية</span>
          {next ? (
            <b className="flex flex-wrap items-center gap-2 text-lg sm:text-xl">
              {next.prayer === "jumuah" ? "الجمعة" : IMAMATE_PRAYER_LABELS[next.prayer]} {dayName(next.date, today)}
              <span className="text-sm font-normal text-muted">{time12(next.time)}</span>
              {next.backup && <Tag tone="gold">احتياطي</Tag>}
            </b>
          ) : (
            <b className="text-lg text-[#E6B98C]">مفيش مواعيد جاية. لو الجدول الجديد اتعلن، ضيفه من هنا.</b>
          )}
        </div>
      </div>

      {!doc && (
        <p className="rounded-2xl border border-gold/40 bg-gold/[.05] p-4 text-sm leading-7">
          الفترات دي منقولة من Google Sheet. أول ما تعدّل أي حاجة هتتحفظ في لوحة التحكم، والموقع هيقرا من هنا بدل الشيت.
        </p>
      )}

      <nav aria-label="الأقسام" className="flex gap-2">
        <Link href="/admin/imamate" aria-current={tab === "weeks" ? "page" : undefined} className={chip(tab === "weeks")}>
          الصلوات
        </Link>
        <Link href="/admin/imamate?tab=fridays" aria-current={tab === "fridays" ? "page" : undefined} className={chip(tab === "fridays")}>
          الجُمَع
        </Link>
      </nav>

      {tab === "weeks" ? <WeeksEditor initial={weeks} today={today} /> : <FridaysEditor initial={doc?.fridays ?? []} today={today} />}
    </div>
  );
}
