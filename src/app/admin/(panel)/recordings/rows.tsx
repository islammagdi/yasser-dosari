"use client";

import { NIGHT_PART_LABELS, NIGHT_PART_RAKAT, NIGHT_PARTS } from "@/lib/imamate";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { CatalogEntry } from "@/lib/admin/catalog";
import {
  addDaily,
  addDailyMany,
  addDailyPeriod,
  classifyPending,
  deletePending,
  deletePendingMany,
  linkSurahMany,
  refreshManifest,
  syncFromPlaylists,
  updateEntry,
  type ActionResult,
} from "../../actions";
import { CoverUpload } from "../CoverUpload";
import { SURAH_NAMES } from "@/lib/quran";
import { ask } from "@/lib/confirm";

const SECTION_OPTIONS = [
  { value: "fard", label: "الفروض" },
  { value: "taraweeh", label: "التراويح" },
  { value: "lectures:khutbah", label: "خطب الجمعة" },
  { value: "lectures:lesson", label: "دروس ومحاضرات" },
  { value: "rare", label: "تلاوات نادرة" },
];
const field = "min-h-11 rounded-xl border border-line-strong bg-ink px-3 text-text";
const sectionOf = (e: CatalogEntry) => (e.category === "lectures" ? `lectures:${e.lectureType ?? "lesson"}` : e.category);
const mins = (s?: number) => (s ? `${Math.round(s / 60)} د` : "");

function Status({ r }: { r: ActionResult | null }) {
  if (!r) return null;
  return <span className={`text-sm ${r.ok ? "text-gold-soft" : "text-[#E5636B]"}`}>{r.message}</span>;
}

export function SyncButton({ label }: { label: string }) {
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setR(await syncFromPlaylists()))}
        className="min-h-11 self-start rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
      >
        {pending ? "جارٍ الجلب من يوتيوب… (قد يستغرق دقيقة)" : label}
      </button>
      <Status r={r} />
    </div>
  );
}

export function RefreshManifestButton() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => refreshManifest())}
      className="min-h-9 text-gold-soft underline-offset-4 hover:underline disabled:opacity-50"
    >
      {pending ? "جارٍ التحديث…" : "تحديث القائمة"}
    </button>
  );
}

/**
 * audioUrl: عشان تسمع التسجيل قبل ما تكتب عنوانه وتصنّفه.
 * checked / onCheck: للتحديد والمسح الجماعي.
 */
export function PendingRow({
  id,
  title,
  duration,
  audioUrl,
  checked,
  onCheck,
}: {
  id: string;
  title?: string;
  duration?: number;
  audioUrl?: string;
  checked?: boolean;
  onCheck?: (on: boolean) => void;
}) {
  const [section, setSection] = useState("fard");
  const [name, setName] = useState(title ?? "");
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const [deleted, setDeleted] = useState(false);
  if (deleted)
    return <li className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">اتمسح «{name || title || id}» نهائيًا.</li>;
  // اتصنّف: نعرض رابط إرسال إشعار عنه
  if (r?.ok)
    return (
      <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold/30 bg-gold/5 p-4 text-sm">
        <span>✓ تم تصنيف «{name || title || id}»</span>
        {section !== "hidden" && (
          <a
            href={`/admin/notify?id=${id.startsWith("custom-") ? id : `yt-${id}`}`}
            className="font-semibold text-gold-soft underline-offset-4 hover:underline"
          >
            أرسل إشعارًا عنه
          </a>
        )}
      </li>
    );

  return (
    <li className={`flex flex-col gap-3 rounded-2xl border p-4 ${checked ? "border-[#E5636B]/60 bg-[#E5636B]/5" : "border-line"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 font-semibold">
          {onCheck && (
            <input type="checkbox" checked={!!checked} onChange={(e) => onCheck(e.target.checked)} className="h-5 w-5 accent-[#E5636B]" aria-label={`تحديد ${title || id}`} />
          )}
          {title || "بدون عنوان"}
        </label>
        <span className="text-xs text-muted">
          {mins(duration)} ·{" "}
          {id.startsWith("custom-") ? (
            <span>تسجيل خاص: {id.slice(7)}</span>
          ) : (
            <a
              href={`https://www.youtube.com/watch?v=${id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-gold-soft underline-offset-4 hover:underline"
            >
              {id}
            </a>
          )}
        </span>
      </div>
      {audioUrl && (
        // preload="none": الصفحة فيها تسجيلات كتير، فمفيش تحميل غير لما تدوس تشغيل
        <audio controls preload="none" src={audioUrl} className="h-10 w-full max-w-xl" aria-label={`استماع: ${title || id}`} />
      )}
      {!title && (
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={
            id.startsWith("custom-")
              ? "عنوان التسجيل (اكتب فيه التاريخ والسورة لو تحب: «من سورة الرحمن | 12-9-1446»)"
              : "اكتب العنوان كما في يوتيوب"
          }
          className={field}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select value={section} onChange={(e) => setSection(e.target.value)} className={field}>
          {SECTION_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
          <option value="hidden">إخفاء (لا يظهر في الموقع)</option>
        </select>
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => setR(await classifyPending(id, section, name)))}
          className="min-h-11 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "جارٍ الحفظ…" : "حفظ"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={async () => {
            if (!(await ask(`مسح «${name || title || id}» نهائيًا؟ الملف هيتمسح من R2 ومش هيرجع.`, { confirm: "مسح نهائي", danger: true }))) return;
            start(async () => {
              const res = await deletePending(id);
              if (res.ok) setDeleted(true);
              else setR(res);
            });
          }}
          className="min-h-11 rounded-full border border-[#E5636B]/50 px-5 text-sm font-semibold text-[#E5636B] hover:bg-[#E5636B]/10 disabled:opacity-50"
        >
          مسح نهائي
        </button>
        <Status r={r} />
      </div>
    </li>
  );
}

/** embedded: جوه جدول التسجيلات (مفتوح على طول ومن غير سطر العنوان) */
export function EntryRow({
  id,
  entry,
  embedded = false,
  hasCover = false,
}: {
  id: string;
  entry: CatalogEntry;
  embedded?: boolean;
  hasCover?: boolean;
}) {
  const [open, setOpen] = useState(embedded);
  // جوه خلية جدول مينفعش li
  const Wrap = embedded ? "div" : "li";
  const [section, setSection] = useState(sectionOf(entry));
  const [title, setTitle] = useState(entry.title ?? "");
  const [subtitle, setSubtitle] = useState(entry.subtitle ?? "");
  const [y, setY] = useState(entry.hijriYear ?? "");
  const [m, setM] = useState(entry.hijriMonth ?? "");
  const [d, setD] = useState(entry.hijriDay ?? "");
  const [surahs, setSurahs] = useState<number[]>(entry.surahs ?? []);
  const [night, setNight] = useState(entry.night ?? "");
  const [nightPrayer, setNightPrayer] = useState(entry.nightPrayer ?? "");
  const [nightPart, setNightPart] = useState(entry.nightPart ?? "");
  const [hidden, setHidden] = useState(!!entry.hidden);
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const label = entry.title || entry.prayerLabel || id;
  const date = entry.hijriYear ? `${entry.hijriDay ?? "؟"}/${entry.hijriMonth ?? "؟"}/${entry.hijriYear}` : "";
  const toNum = (v: string | number) => (v === "" ? null : Number(v));

  return (
    <Wrap className={embedded ? undefined : `rounded-2xl border p-4 ${hidden ? "border-dashed border-line opacity-70" : "border-line"}`}>
      {!embedded && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex w-full flex-wrap items-center justify-between gap-2 text-start"
        >
          <span className="flex min-w-0 flex-col">
            <span className="font-semibold">{label}</span>
            {entry.subtitle && <span className="truncate text-sm text-muted">{entry.subtitle}</span>}
          </span>
          <span className="text-xs text-muted">
            {SECTION_OPTIONS.find((o) => o.value === sectionOf(entry))?.label} {date && `· ${date}`} {hidden && "· مخفي"}
          </span>
        </button>
      )}

      {open && (
        <div className={`flex flex-col gap-3 text-sm ${embedded ? "" : "mt-4 border-t border-line pt-4"}`}>
          {id.startsWith("custom-") && (
            <div className="flex flex-wrap items-center gap-2">
              <span>الغلاف:</span>
              <CoverUpload id={id} hasCover={hasCover} />
            </div>
          )}
          <label className="flex flex-col gap-1">
            القسم
            <select value={section} onChange={(e) => setSection(e.target.value)} className={field}>
              {SECTION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            العنوان {entry.category === "fard" && <span className="text-xs text-muted">(الفروض تُعرض باسم الصلاة، فاتركه فارغًا عادةً)</span>}
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1">
            الوصف
            <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className={field} />
          </label>
          <div className="flex flex-wrap gap-2">
            <label className="flex flex-col gap-1">
              اليوم
              <input type="number" value={d} onChange={(e) => setD(e.target.value)} className={`${field} w-20`} />
            </label>
            <label className="flex flex-col gap-1">
              الشهر
              <input type="number" value={m} onChange={(e) => setM(e.target.value)} className={`${field} w-20`} />
            </label>
            <label className="flex flex-col gap-1">
              السنة الهجرية
              <input type="number" value={y} onChange={(e) => setY(e.target.value)} className={`${field} w-28`} />
            </label>
          </div>
          {section === "taraweeh" && (
            <div className="flex flex-wrap gap-2">
              <label className="flex flex-col gap-1">
                الليلة
                <input type="number" min={1} max={30} value={night} onChange={(e) => setNight(e.target.value)} className={`${field} w-20`} />
              </label>
              <label className="flex flex-col gap-1">
                الصلاة
                <select value={nightPrayer} onChange={(e) => setNightPrayer(e.target.value as typeof nightPrayer)} className={field}>
                  <option value="">من جدول رمضان</option>
                  <option value="taraweeh">التراويح</option>
                  <option value="tahajjud">التهجد</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                الجزء
                <select value={nightPart} onChange={(e) => setNightPart(e.target.value as typeof nightPart)} className={field}>
                  <option value="">من جدول رمضان</option>
                  {NIGHT_PARTS.map((p) => (
                    <option key={p} value={p}>
                      {NIGHT_PART_LABELS[p]} ({NIGHT_PART_RAKAT[p]})
                    </option>
                  ))}
                </select>
              </label>
              <p className="w-full text-xs text-muted">لو الشيخ صلّى جزء واحد في الليلة دي، سيبهم «من جدول رمضان» والموقع هيعرفهم لوحده.</p>
            </div>
          )}
          <SurahsPicker value={surahs} onChange={setSurahs} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} className="h-5 w-5 accent-[#CDAA62]" />
            إخفاء من الموقع
          </label>
          {entry.searchText && <p className="text-xs text-muted">العنوان الأصلي: {entry.searchText}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () =>
                  setR(
                    await updateEntry(id, {
                      section,
                      title,
                      subtitle,
                      hijriYear: toNum(y),
                      hijriMonth: toNum(m),
                      hijriDay: toNum(d),
                      hidden,
                      surahs,
                      ...(section === "taraweeh" && {
                        night: toNum(night),
                        nightPrayer: nightPrayer || null,
                        nightPart: nightPart || null,
                      }),
                    }),
                  ),
                )
              }
              className="min-h-11 rounded-full bg-accent px-6 font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
            >
              {pending ? "جارٍ الحفظ…" : "حفظ"}
            </button>
            {!id.startsWith("custom-") && (
              <a
                href={`https://www.youtube.com/watch?v=${id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-gold-soft underline-offset-4 hover:underline"
              >
                فتح في يوتيوب
              </a>
            )}
            <Status r={r} />
          </div>
        </div>
      )}
    </Wrap>
  );
}

export type SurahInfo = { list: number[]; source: "manual" | "auto" | "none" };

/** زرار صغير في الصف: يضيف التلاوة لقائمة «تلاوة اليوم» */
function AddToDaily({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  return (
    <button
      type="button"
      disabled={pending || !!r?.ok}
      title={r?.message ?? "إضافة لقائمة تلاوة اليوم"}
      onClick={() => start(async () => setR(await addDaily(id)))}
      className={`min-h-10 whitespace-nowrap rounded-full px-3 text-xs font-semibold disabled:opacity-60 ${r && !r.ok ? "text-[#E5636B]" : "text-gold-soft hover:bg-gold/10"}`}
    >
      {pending ? "…" : r?.ok ? "✓ في تلاوة اليوم" : r ? "تعذّر" : "+ تلاوة اليوم"}
    </button>
  );
}

/** جدول التسجيلات مع التحديد والعمليات الجماعية (ربط بسورة، تلاوة اليوم) */
export function EntryTable({ rows }: { rows: { id: string; entry: CatalogEntry; cover: string | null; surahs: SurahInfo }[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [surah, setSurah] = useState(0);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const all = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const recIds = () => rows.filter((r) => sel.has(r.id) && !r.entry.hidden).map((r) => (r.id.startsWith("custom-") ? r.id : `yt-${r.id}`));
  const toggle = (id: string, on: boolean) =>
    setSel((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const r = await fn();
      setMsg(r);
      if (r.ok) {
        setSel(new Set());
        router.refresh();
      }
    });
  const btn = "min-h-10 rounded-full px-4 text-sm font-semibold disabled:opacity-40";
  const small = "min-h-10 rounded-xl border border-line-strong bg-ink px-2 text-sm text-text";

  return (
    <div className="flex flex-col gap-3">
      {(sel.size > 0 || msg) && (
        <div className="sticky top-20 z-10 flex flex-col gap-3 rounded-2xl border border-gold/40 bg-raised/95 p-3 text-sm backdrop-blur">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold">{sel.size ? `محدد ${sel.size}` : "مفيش تحديد"}</span>
            {sel.size > 0 && (
              <button type="button" onClick={() => setSel(new Set())} className="text-muted hover:underline">
                إلغاء التحديد
              </button>
            )}
            {msg && <Status r={msg} />}
          </div>
          {sel.size > 0 && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <span className="flex flex-wrap items-center gap-2">
                <select value={surah} onChange={(e) => setSurah(Number(e.target.value))} aria-label="السورة" className={small}>
                  <option value={0}>اختار سورة…</option>
                  {SURAH_NAMES.map((name, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}. {name}
                    </option>
                  ))}
                </select>
                <button type="button" disabled={pending || !surah} onClick={() => run(() => linkSurahMany([...sel], surah))} className={`${btn} bg-accent text-accent-ink`}>
                  اربطهم بالسورة
                </button>
              </span>
              <button type="button" disabled={pending} onClick={() => run(() => addDailyMany(recIds()))} className={`${btn} border border-gold/50 text-gold-soft`}>
                أضفهم لتلاوة اليوم
              </button>
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-muted">أو ثبّتهم على فترة:</span>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="من يوم" className={small} />
                <span className="text-muted">←</span>
                <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="لحد يوم" className={small} />
                <button
                  type="button"
                  disabled={pending || !from || !to}
                  onClick={() => run(() => addDailyPeriod(recIds().join("\n"), from, to))}
                  className={`${btn} border border-gold/50 text-gold-soft`}
                >
                  حفظ الفترة
                </button>
              </span>
            </div>
          )}
        </div>
      )}
      {/* جدول: على الموبايل بيتسحب بالعرض */}
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="bg-fg/5 text-start text-xs text-muted">
            <tr>
              <th scope="col" className="w-10 px-3 py-2.5 text-start">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                  aria-label="تحديد كل الصفحة"
                  className="h-5 w-5 accent-[#CDAA62]"
                />
              </th>
              {["الغلاف", "العنوان", "الوصف", "السور", "التاريخ", "القسم", "الحالة", ""].map((h, i) => (
                <th key={i} scope="col" className="px-3 py-2.5 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <EntryTableRow key={r.id} {...r} checked={sel.has(r.id)} onCheck={(on) => toggle(r.id, on)} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** صف في جدول التسجيلات، والضغط على «تعديل» بيفتح فورم التعديل تحته */
export function EntryTableRow({
  id,
  entry,
  cover,
  surahs,
  checked,
  onCheck,
}: {
  id: string;
  entry: CatalogEntry;
  cover: string | null;
  surahs: SurahInfo;
  checked: boolean;
  onCheck: (on: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = entry.title || entry.prayerLabel || id;
  // نفس رابط صفحة التسجيل في الموقع
  const recId = id.startsWith("custom-") ? id : `yt-${id}`;
  const pageHref = `/${entry.category}/${recId}`;
  const needsSurah = entry.category !== "lectures";
  const date = entry.hijriYear ? `${entry.hijriDay ?? "؟"}/${entry.hijriMonth ?? "؟"}/${entry.hijriYear}` : "—";
  const td = "px-3 py-2.5 align-middle";
  return (
    <>
      <tr className={`border-t border-line ${checked ? "bg-gold/[0.06]" : ""} ${entry.hidden ? "opacity-60" : ""}`}>
        <td className={`${td} w-10`}>
          <input type="checkbox" checked={checked} onChange={(e) => onCheck(e.target.checked)} aria-label={`تحديد ${label}`} className="h-5 w-5 accent-[#CDAA62]" />
        </td>
        <td className={td}>
          {cover ? (
            // صورة عادية من غير تحسين Vercel (عشان متستهلكش الحصة)
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" loading="lazy" className="h-11 w-11 rounded-lg object-cover" />
          ) : (
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-fg/5 text-xs text-muted" title="من غير غلاف">
              —
            </span>
          )}
        </td>
        <td className={`${td} max-w-[260px]`}>
          {entry.hidden ? (
            <span className="line-clamp-2 font-semibold" title="مخفي، فملوش صفحة في الموقع">
              {label}
            </span>
          ) : (
            <a href={pageHref} target="_blank" rel="noreferrer" className="line-clamp-2 font-semibold hover:text-gold-soft hover:underline" title="فتح صفحة التلاوة">
              {label} <span aria-hidden className="text-xs text-muted">↗</span>
            </a>
          )}
        </td>
        <td className={`${td} max-w-[220px] text-muted`}>
          <span className="line-clamp-2">{entry.subtitle || "—"}</span>
        </td>
        <td className={`${td} max-w-[200px]`}>
          {surahs.list.length ? (
            <span className="flex flex-col gap-1">
              <span className="line-clamp-2">{surahs.list.map((n) => SURAH_NAMES[n - 1]).join("، ")}</span>
              <span className={`w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold ${surahs.source === "manual" ? "bg-accent/15 text-accent dark:text-gold" : "bg-fg/10 text-muted"}`}>
                {surahs.source === "manual" ? "يدوي" : "من الوصف"}
              </span>
            </span>
          ) : needsSurah ? (
            <span className="whitespace-nowrap rounded-full bg-[#E5636B]/15 px-2.5 py-1 text-xs font-semibold text-[#E5636B]">مش مربوطة</span>
          ) : (
            <span className="text-muted">—</span>
          )}
        </td>
        <td className={`${td} whitespace-nowrap tabular-nums`}>{date}</td>
        <td className={`${td} whitespace-nowrap`}>{SECTION_OPTIONS.find((o) => o.value === sectionOf(entry))?.label}</td>
        <td className={td}>
          <span
            className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${entry.hidden ? "bg-fg/10 text-muted" : "bg-accent/15 text-accent dark:text-gold"}`}
          >
            {entry.hidden ? "مخفي" : "ظاهر"}
          </span>
        </td>
        <td className={td}>
          <div className="flex items-center gap-1">
          {!entry.hidden && <AddToDaily id={recId} />}
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="min-h-10 whitespace-nowrap rounded-full border border-line-strong px-4 text-sm font-semibold hover:border-gold/60"
          >
            {open ? "إغلاق" : "تعديل"}
          </button>
          </div>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={9} className="bg-fg/[0.03] px-4 py-4">
            <EntryRow id={id} entry={entry} embedded hasCover={!!cover} />
          </td>
        </tr>
      )}
    </>
  );
}

/** قايمة "بانتظار التصنيف" مع تحديد ومسح جماعي */
export function PendingList({ items }: { items: { id: string; title?: string; duration?: number; audioUrl?: string }[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const all = sel.size === items.length && items.length > 0;

  const toggle = (id: string, on: boolean) =>
    setSel((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  const removeSelected = async () => {
    if (!(await ask(`مسح ${sel.size === 1 ? "التسجيل المحدد" : `الـ ${sel.size} تسجيلات المحددة`} نهائيًا؟ الملفات هتتمسح من R2 ومش هترجع.`, { confirm: "مسح نهائي", danger: true }))) return;
    start(async () => {
      const r = await deletePendingMany([...sel]);
      setMsg(r);
      if (r.ok) {
        setSel(new Set());
        router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="sticky top-20 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-raised/95 p-3 text-sm backdrop-blur">
        <label className="flex min-h-10 cursor-pointer items-center gap-2 font-semibold">
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => setSel(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())}
            className="h-5 w-5 accent-[#E5636B]"
          />
          تحديد الكل
        </label>
        <span className="text-muted">{sel.size ? `محدد ${sel.size}` : `${items.length} تسجيل`}</span>
        <button
          type="button"
          onClick={removeSelected}
          disabled={!sel.size || pending}
          className="min-h-10 rounded-full bg-[#E5636B] px-5 font-semibold text-white disabled:opacity-40"
        >
          {pending ? "جارٍ المسح…" : "مسح المحدد"}
        </button>
        {msg && <Status r={msg} />}
      </div>
      <ul className="flex flex-col gap-2">
        {items.map((i) => (
          <PendingRow key={i.id} {...i} checked={sel.has(i.id)} onCheck={(on) => toggle(i.id, on)} />
        ))}
      </ul>
    </div>
  );
}

/**
 * السور اللي في التسجيل بإيدك: لما وصف يوتيوب مش بيقول اسم السورة.
 * لو فاضية، الموقع بيقرا السور من العنوان والوصف زي الأول.
 */
function SurahsPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span>
        السور اللي في التسجيل <span className="text-xs text-muted">(لو فاضية، بتتقري من الوصف تلقائي)</span>
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {value.map((n) => (
          <span key={n} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-gold/15 pe-1.5 ps-3 text-sm">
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
            if (n && !value.includes(n)) onChange([...value, n].sort((a, b) => a - b));
          }}
          aria-label="إضافة سورة"
          className="min-h-9 rounded-full border border-line-strong bg-ink px-3 text-sm"
        >
          <option value="">+ إضافة سورة</option>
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
