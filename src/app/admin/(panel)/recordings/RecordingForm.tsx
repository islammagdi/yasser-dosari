"use client";

import type { CatalogEntry } from "@/lib/admin/catalog";
import { SECTIONS, sectionOf, type Section } from "./sections";
import { hijriMonthName, PRAYER_LABELS } from "@/lib/categories";
import { SURAH_NAMES } from "@/lib/quran";
import type { Prayer, RecordingNightPart } from "@/types";
import type { EntryPatch } from "../../actions";
import { field, input } from "../../ui";

/**
 * حقول التسجيل في نافذة الرفع والتعديل. كل قسم ليه حقوله:
 *   فرض: الصلاة والتاريخ والسور (العنوان بيتبني منهم)
 *   تراويح: الليلة والسنة والسور
 *   خطبة: العنوان (اختياري) والوصف والتاريخ
 *   درس: العنوان والوصف والتاريخ (اختياري)
 *   نادرة: العنوان والوصف والسور
 */

export { SECTIONS, sectionLabel, sectionOf, type Section } from "./sections";

const NIGHT_PRAYERS = { taraweeh: "التراويح", tahajjud: "التهجد" } as const;
/** أجزاء صلاة الليل زي جدول الحرم، وعدد ركعات كل جزء */
const NIGHT_PARTS: Record<RecordingNightPart, [string, string]> = {
  first: ["التسليمات الأولى", "٤ ركعات"],
  second: ["التسليمات الثانية", "٤ ركعات"],
  last: ["التسليمات الأخيرة مع الوتر", "إمامين: ٦ ركعات"],
  witr: ["الشفع والوتر", "٣ أئمة: ٣ ركعات"],
};
const FARD: Prayer[] = ["fajr", "maghrib", "isha"];
const OTHER_PRAYERS: Prayer[] = ["jumuah", "eid", "istisqa", "kusuf", "khusuf"];

export interface FormValues {
  section: Section;
  title: string;
  subtitle: string;
  prayers: Prayer[];
  night: string;
  nightPrayer: "" | "taraweeh" | "tahajjud";
  nightPart: "" | RecordingNightPart;
  day: string;
  month: string;
  year: string;
  surahs: number[];
  hidden: boolean;
}

export const emptyValues = (section: Section = "fard"): FormValues => ({
  section,
  title: "",
  subtitle: "",
  prayers: [],
  night: "",
  nightPrayer: "",
  nightPart: "",
  day: "",
  month: "",
  year: "",
  surahs: [],
  hidden: false,
});

/** الصلوات اللي في التسجيل من اسمه: «صلاتا المغرب والعشاء» ← [maghrib, isha] */
function prayersOf(e: CatalogEntry): Prayer[] {
  const found = (Object.keys(PRAYER_LABELS) as Prayer[]).filter((p) => e.prayerLabel?.includes(PRAYER_LABELS[p]));
  return found.length ? found : e.prayer ? [e.prayer] : [];
}

export function valuesOf(e: CatalogEntry): FormValues {
  const s = (v?: number) => (v ? String(v) : "");
  return {
    section: sectionOf(e),
    title: e.title ?? "",
    subtitle: e.subtitle ?? "",
    prayers: prayersOf(e),
    night: s(e.night),
    nightPrayer: e.nightPrayer ?? "",
    nightPart: e.nightPart ?? "",
    day: s(e.hijriDay),
    month: s(e.hijriMonth),
    year: s(e.hijriYear),
    surahs: e.surahs ?? [],
    hidden: !!e.hidden,
  };
}

const has = (section: Section) => ({
  prayers: section === "fard",
  night: section === "taraweeh",
  title: section === "lectures:khutbah" || section === "lectures:lesson" || section === "rare",
  titleRequired: section === "lectures:lesson" || section === "rare",
  date: section === "fard" || section.startsWith("lectures"),
  year: section === "taraweeh",
  surahs: section === "fard" || section === "taraweeh" || section === "rare",
});

/**
 * اللي هيتبعت للسيرفر (updateEntry).
 * onlyFilled: للتصنيف، الحقول الفاضية متتبعتش عشان اللي اتقرا من العنوان الأصلي يفضل.
 */
export function toPatch(v: FormValues, onlyFilled = false): EntryPatch {
  const f = has(v.section);
  const num = (x: string) => (x.trim() ? Number(x) : null);
  const keep = (x: string) => !onlyFilled || x.trim() !== "";
  return {
    section: v.section,
    hidden: v.hidden,
    ...(keep(v.subtitle) && { subtitle: v.subtitle }),
    ...(f.surahs && (!onlyFilled || v.surahs.length) && { surahs: v.surahs }),
    ...(f.title && keep(v.title) && { title: v.title }),
    ...(f.prayers && v.prayers.length && { prayers: v.prayers }),
    ...(f.night && keep(v.night) && { night: num(v.night) }),
    ...(f.night && (!onlyFilled || v.nightPrayer) && { nightPrayer: v.nightPrayer || null }),
    ...(f.night && (!onlyFilled || v.nightPart) && { nightPart: v.nightPart || null }),
    ...((f.date || f.year) && keep(v.year) && { hijriYear: num(v.year) }),
    ...(f.date && keep(v.month) && { hijriMonth: num(v.month) }),
    ...(f.date && keep(v.day) && { hijriDay: num(v.day) }),
  };
}

/** رسالة لو فيه حقل لازم ناقص، أو null */
export function missing(v: FormValues): string | null {
  const f = has(v.section);
  if (f.titleRequired && !v.title.trim()) return "اكتب العنوان";
  if (f.prayers && !v.prayers.length) return "اختار الصلاة";
  if (f.night && !v.night.trim()) return "اكتب رقم الليلة";
  return null;
}

const ar = (n: string) => (n ? Number(n).toLocaleString("ar-EG", { useGrouping: false }) : "");
const dateText = (v: FormValues) =>
  [v.day && ar(v.day), v.month && hijriMonthName(Number(v.month)), v.year && `${ar(v.year)} هـ`].filter(Boolean).join(" ");

/** الاسم اللي هيظهر بيه على الموقع (للفروض والتراويح والخطب بيتبني من الحقول) */
export function previewTitle(v: FormValues): string {
  if (v.section === "fard") {
    if (!v.prayers.length) return "";
    const names = v.prayers.map((p) => PRAYER_LABELS[p]).join(" و");
    const label = v.prayers.length === 1 ? `صلاة ${names}` : v.prayers.length === 2 ? `صلاتا ${names}` : `صلوات ${names}`;
    const d = dateText(v);
    return d ? `${label}، ${d}` : label;
  }
  if (v.section === "taraweeh") {
    if (!v.night) return "";
    const part = [v.nightPrayer && NIGHT_PRAYERS[v.nightPrayer], v.nightPart && NIGHT_PARTS[v.nightPart][0]].filter(Boolean).join(": ");
    return `ليلة ${ar(v.night)} رمضان${v.year ? ` ${ar(v.year)} هـ` : ""}${part ? ` · ${part}` : ""}`;
  }
  if (v.section === "lectures:khutbah" && !v.title.trim()) {
    const d = dateText(v);
    return `خطبة الجمعة${d ? `، ${d}` : ""}`;
  }
  return v.title.trim();
}

export function RecordingFields({
  values: v,
  onChange,
  disabled,
  showSection = true,
}: {
  values: FormValues;
  onChange: (v: FormValues) => void;
  disabled?: boolean;
  showSection?: boolean;
}) {
  const set = (p: Partial<FormValues>) => onChange({ ...v, ...p });
  const f = has(v.section);
  const preview = previewTitle(v);

  return (
    <fieldset disabled={disabled} className="flex flex-col gap-4">
      {showSection && (
        <div className={field}>
          القسم
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="القسم">
            {SECTIONS.map((s) => (
              <button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={v.section === s.value}
                onClick={() => set({ section: s.value })}
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                  v.section === s.value ? "border-accent bg-accent/[.14] text-gold-soft" : "border-line-strong text-[#C9D2CD] hover:border-gold/50"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {f.prayers && (
        <div className={field}>
          الصلاة *
          <div className="flex flex-wrap items-center gap-2">
            {[...FARD, ...OTHER_PRAYERS].map((p) => {
              const on = v.prayers.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ prayers: on ? v.prayers.filter((x) => x !== p) : [...v.prayers, p] })}
                  className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${on ? "border-accent bg-accent text-accent-ink" : `${OTHER_PRAYERS.includes(p) ? "border-dashed" : ""} border-line-strong text-text hover:border-gold/50`}`}
                >
                  {PRAYER_LABELS[p]}
                </button>
              );
            })}
          </div>
          <span className="text-xs font-normal text-muted">لو التسجيل فيه صلاتين (زي المغرب والعشاء) اختار الاتنين. الجمعة والعيد والاستسقاء والكسوف والخسوف بيظهروا مع الفروض.</span>
        </div>
      )}

      {f.night && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className={field}>
            الصلاة
            <div className="flex w-fit rounded-xl border border-line-strong bg-ink p-[3px]" role="radiogroup" aria-label="التراويح ولا التهجد">
              {(["taraweeh", "tahajjud"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={v.nightPrayer === k}
                  onClick={() => set({ nightPrayer: v.nightPrayer === k ? "" : k })}
                  className={`min-h-9 rounded-[9px] px-5 text-[13px] font-semibold ${v.nightPrayer === k ? "bg-accent text-accent-ink" : "text-muted hover:text-text"}`}
                >
                  {NIGHT_PRAYERS[k]}
                </button>
              ))}
            </div>
          </div>
          <label className={field}>
            التسليمات
            <select value={v.nightPart} onChange={(e) => set({ nightPart: e.target.value as FormValues["nightPart"] })} className={input}>
              <option value="">مش محدد</option>
              {(Object.keys(NIGHT_PARTS) as RecordingNightPart[]).map((k) => (
                <option key={k} value={k}>
                  {NIGHT_PARTS[k][0]} ({NIGHT_PARTS[k][1]})
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {f.night && (
        <div className="grid grid-cols-2 gap-3">
          <label className={field}>
            رقم الليلة *
            <input type="number" inputMode="numeric" min={1} max={30} value={v.night} onChange={(e) => set({ night: e.target.value })} placeholder="مثلًا ٢٧" className={input} />
          </label>
          <label className={field}>
            السنة الهجرية
            <input type="number" inputMode="numeric" value={v.year} onChange={(e) => set({ year: e.target.value })} placeholder="١٤٤٨" className={input} />
          </label>
        </div>
      )}

      {f.title && (
        <label className={field}>
          <span>
            العنوان {f.titleRequired ? "*" : <span className="font-normal text-muted">(اختياري)</span>}
          </span>
          <input
            value={v.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder={v.section === "lectures:khutbah" ? "سيبه فاضي وهيبقى «خطبة الجمعة» بالتاريخ" : "مثلًا: تلاوة نادرة من مسجد قباء"}
            className={input}
          />
        </label>
      )}

      <label className={field}>
        <span>
          الوصف <span className="font-normal text-muted">(اختياري)</span>
        </span>
        <input
          value={v.subtitle}
          onChange={(e) => set({ subtitle: e.target.value })}
          placeholder={f.surahs ? "مثلًا: يتجلّى في سورة يوسف" : "سطر قصير تحت العنوان"}
          className={input}
        />
      </label>

      {f.date && (
        <div className={field}>
          <span>
            التاريخ الهجري {v.section === "lectures:lesson" && <span className="font-normal text-muted">(اختياري)</span>}
          </span>
          <div className="grid grid-cols-[80px_minmax(0,1fr)_100px] gap-2">
            <input type="number" inputMode="numeric" min={1} max={30} value={v.day} onChange={(e) => set({ day: e.target.value })} placeholder="اليوم" aria-label="اليوم" className={input} />
            <select value={v.month} onChange={(e) => set({ month: e.target.value })} aria-label="الشهر" className={input}>
              <option value="">الشهر</option>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {hijriMonthName(i + 1)}
                </option>
              ))}
            </select>
            <input type="number" inputMode="numeric" value={v.year} onChange={(e) => set({ year: e.target.value })} placeholder="السنة" aria-label="السنة" className={input} />
          </div>
        </div>
      )}

      {f.surahs && <SurahsPicker value={v.surahs} onChange={(surahs) => set({ surahs })} />}

      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={!v.hidden} onChange={(e) => set({ hidden: !e.target.checked })} className="h-5 w-5 accent-[#CDAA62]" />
        ظاهر للزوار
      </label>

      {preview && (
        <p className="rounded-xl bg-ink/70 px-3 py-2.5 text-[13px] text-muted">
          هيظهر على الموقع باسم: <b className="text-text">{preview}</b>
        </p>
      )}
    </fieldset>
  );
}

/** السور بإيدك. لو فاضية، الموقع بيقرا السور من العنوان والوصف */
export function SurahsPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className={field}>
      <span>
        السور <span className="font-normal text-muted">(لو فاضية بتتقري من الوصف لوحدها)</span>
      </span>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-line-strong bg-ink p-1.5">
        {value.map((n) => (
          <span key={n} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-gold/[.14] pe-1 ps-3 text-[13px] font-semibold text-gold-soft">
            {SURAH_NAMES[n - 1]}
            <button
              type="button"
              onClick={() => onChange(value.filter((x) => x !== n))}
              aria-label={`شيل سورة ${SURAH_NAMES[n - 1]}`}
              className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-fg/10"
            >
              ×
            </button>
          </span>
        ))}
        <select
          value=""
          onChange={(e) => {
            const n = Number(e.target.value);
            if (n && !value.includes(n)) onChange([...value, n]);
          }}
          aria-label="إضافة سورة"
          className="min-h-8 flex-1 rounded-full bg-transparent px-2 text-[13px] font-normal text-muted"
        >
          <option value="">+ سورة</option>
          {SURAH_NAMES.map((name, i) => (
            <option key={i} value={i + 1} disabled={value.includes(i + 1)}>
              {i + 1}. {name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
