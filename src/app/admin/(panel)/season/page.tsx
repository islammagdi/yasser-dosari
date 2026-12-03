import { loadSeasonMode } from "@/lib/admin/seasonStore";
import { seasonAt } from "@/lib/season";
import { daysFromToday, hijriOf, hijriToIso } from "@/lib/imamate";
import { toArabicDigits } from "@/lib/format";
import { SeasonForm } from "./SeasonForm";

export default async function AdminSeasonPage() {
  const mode = await loadSeasonMode();
  const now = new Date();
  const auto = seasonAt(now);
  const shown = mode === "auto" ? auto : mode;
  // أول رمضان جاي (أو الحالي)
  const h = hijriOf(now);
  const start = hijriToIso(h.m >= 9 ? h.y + 1 : h.y, 9, 1);
  const days = start ? daysFromToday(start, now) : null;
  const label = shown === "ramadan" ? "رمضان" : shown === "eid" ? "العيد" : "عادي";

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-4xl font-bold">وضع رمضان</h1>
        <p className="text-muted">شكل الموقع لكل الزوار. التغيير بيظهر على الموقع خلال دقيقة.</p>
      </div>
      <p className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold/40 bg-gold/5 px-4 py-3">
        <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-gold shadow-[0_0_0_5px_rgb(var(--c-gold)/0.18)]" />
        <b>الموقع دلوقتي: {label}</b>
        {auto === "regular" && days != null && days > 0 && (
          <span className="text-muted">· رمضان بيبدأ تلقائيًا بعد {toArabicDigits(days)} يوم</span>
        )}
      </p>
      <SeasonForm initial={mode} />
      <p className="text-sm leading-7 text-muted">
        المعاينة بتفتح الموقع بشكل رمضان ليك انت بس على الجهاز ده، من غير ما الزوار يشوفوه. وللرجوع للطبيعي افتح أي صفحة بـ
        <span dir="ltr"> ?season=auto</span>.
      </p>
    </div>
  );
}
