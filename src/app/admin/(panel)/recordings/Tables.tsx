"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import type { CatalogEntry } from "@/lib/admin/catalog";
import { SURAH_NAMES } from "@/lib/quran";
import { ask } from "@/lib/confirm";
import { addDaily, addDailyMany, addDailyPeriod, deleteEntries, deletePending, deletePendingMany, linkSurahMany, setEntriesHidden, type ActionResult } from "../../actions";
import { btnDanger, Tag, type Tone } from "../../ui";
import { confirmDelete } from "./confirm";
import { ClassifyButton, EditButton } from "./Modals";
import { sectionLabel, sectionOf } from "./sections";
import { StoryLink } from "../../StoryLink";

export interface EntryRowData {
  id: string;
  entry: CatalogEntry;
  /** الاسم زي ما بيظهر على الموقع */
  label: string;
  cover: string | null;
  surahs: { list: number[]; source: "manual" | "auto" | "none" };
  date: string;
}

const SECTION_TONE: Record<string, Tone> = { fard: "gold", taraweeh: "green", "lectures:khutbah": "blue", "lectures:lesson": "blue", rare: "orange" };
const NEEDS_SURAH = new Set(["fard", "taraweeh", "rare"]);
const recIdOf = (id: string) => (id.startsWith("custom-") ? id : `yt-${id}`);

function Msg({ r }: { r: ActionResult | null }) {
  if (!r) return null;
  return <span className={`text-sm ${r.ok ? "text-gold-soft" : "text-[#F0A49E]"}`}>{r.message}</span>;
}

const check = "h-[18px] w-[18px] accent-[#CDAA62]";

/** جدول التسجيلات مع التحديد والعمليات الجماعية (ربط بسورة، تلاوة اليوم) */
export function EntryTable({ rows }: { rows: EntryRowData[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [surah, setSurah] = useState(0);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const all = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const recIds = () => rows.filter((r) => sel.has(r.id) && !r.entry.hidden).map((r) => recIdOf(r.id));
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
  const small = "min-h-9 rounded-full border border-line-strong bg-ink px-3 text-[13px] text-text";
  const act = "min-h-9 rounded-full px-4 text-[13px] font-semibold disabled:opacity-40";

  return (
    <div className="flex flex-col gap-3">
      {(sel.size > 0 || msg) && (
        <div className="sticky top-16 z-20 flex flex-col gap-3 rounded-2xl border border-gold/40 bg-[#18251F]/95 p-3 text-sm shadow-float backdrop-blur lg:top-3">
          <div className="flex flex-wrap items-center gap-3">
            <b>{sel.size ? `محدد ${sel.size.toLocaleString("ar-EG")}` : "مفيش تحديد"}</b>
            {sel.size > 0 && (
              <button type="button" onClick={() => setSel(new Set())} className="text-muted hover:underline">
                إلغاء التحديد
              </button>
            )}
            <Msg r={msg} />
          </div>
          {sel.size > 0 && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <span className="flex flex-wrap items-center gap-2">
                <select value={surah} onChange={(e) => setSurah(Number(e.target.value))} aria-label="السورة" className={small}>
                  <option value={0}>اختار سورة…</option>
                  {SURAH_NAMES.map((name, i) => (
                    <option key={i} value={i + 1}>
                      {i + 1}. {name}
                    </option>
                  ))}
                </select>
                <button type="button" disabled={pending || !surah} onClick={() => run(() => linkSurahMany([...sel], surah))} className={`${act} bg-accent text-accent-ink`}>
                  اربطهم بالسورة
                </button>
              </span>
              <button type="button" disabled={pending} onClick={() => run(() => addDailyMany(recIds()))} className={`${act} border border-gold/50 text-gold-soft`}>
                ضيفهم لتلاوة اليوم
              </button>
              <span className="flex items-center gap-2">
                <button type="button" disabled={pending} onClick={() => run(() => setEntriesHidden([...sel], true))} className={`${act} border border-line-strong`}>
                  إخفاء
                </button>
                <button type="button" disabled={pending} onClick={() => run(() => setEntriesHidden([...sel], false))} className={`${act} border border-line-strong`}>
                  إظهار
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={async () => (await confirmDelete(sel.size)) && run(() => deleteEntries([...sel]))}
                  className={`${act} border border-[#E5636B]/50 text-[#F0A49E]`}
                >
                  حذف نهائي
                </button>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-muted">أو فترة:</span>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="من يوم" className={small} />
                <span className="text-muted">←</span>
                <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="لحد يوم" className={small} />
                <button
                  type="button"
                  disabled={pending || !from || !to}
                  onClick={() => run(() => addDailyPeriod(recIds().join("\n"), from, to))}
                  className={`${act} border border-gold/50 text-gold-soft`}
                >
                  احفظ الفترة
                </button>
              </span>
            </div>
          )}
        </div>
      )}
      <div className="overflow-x-auto rounded-3xl border border-line bg-surface px-2">
        <table className="admin-table min-w-[1040px]">
          <thead>
            <tr>
              <th className="w-8">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                  aria-label="تحديد كل الصفحة"
                  className={check}
                />
              </th>
              <th className="w-14" aria-label="الغلاف" />
              <th>العنوان</th>
              <th>القسم</th>
              <th>السور</th>
              <th>التاريخ</th>
              <th>الحالة</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Row key={r.id} r={r} checked={sel.has(r.id)} onCheck={(on) => toggle(r.id, on)} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Row({ r, checked, onCheck }: { r: EntryRowData; checked: boolean; onCheck: (on: boolean) => void }) {
  const { id, entry } = r;
  const section = sectionOf(entry);
  const pageHref = `/${entry.category}/${recIdOf(id)}`;
  return (
    <tr className={`${checked ? "bg-gold/[.06]" : ""} ${entry.hidden ? "opacity-55" : ""}`}>
      <td>
        <input type="checkbox" checked={checked} onChange={(e) => onCheck(e.target.checked)} aria-label={`تحديد ${r.label}`} className={check} />
      </td>
      <td>
        {r.cover ? (
          // صورة عادية من غير تحسين Vercel (عشان متستهلكش الحصة)
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.cover} alt="" loading="lazy" className="h-11 w-11 rounded-xl object-cover" />
        ) : (
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-b from-[#1E4A3C] to-[#0F241D] text-[10px] text-muted" title="من غير غلاف">
            —
          </span>
        )}
      </td>
      <td className="max-w-[340px]">
        <span className="flex min-w-0 flex-col gap-0.5">
          {entry.hidden ? (
            <b className="truncate font-medium">{r.label}</b>
          ) : (
            <a href={pageHref} target="_blank" rel="noreferrer" className="truncate font-medium hover:text-gold-soft" title="افتح صفحة التلاوة">
              {r.label}
            </a>
          )}
          {entry.subtitle && <span className="truncate text-xs text-muted">{entry.subtitle}</span>}
        </span>
      </td>
      <td>
        <Tag tone={SECTION_TONE[section]}>{sectionLabel(section)}</Tag>
      </td>
      <td className="max-w-[200px]">
        {r.surahs.list.length ? (
          <span className="block truncate text-[13px]" title={r.surahs.source === "manual" ? "متربطة بإيدك" : "متقرية من الوصف"}>
            {r.surahs.list.map((n) => SURAH_NAMES[n - 1]).join("، ")}
            {r.surahs.source === "auto" && <span className="ms-1 text-[11px] text-muted">(من الوصف)</span>}
          </span>
        ) : NEEDS_SURAH.has(entry.category) ? (
          <Tag tone="red">مش مربوطة</Tag>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className="whitespace-nowrap text-[13px] text-muted">{r.date || "—"}</td>
      <td>{entry.hidden ? <Tag tone="grey">مخفي</Tag> : <Tag tone="green">ظاهر</Tag>}</td>
      <td>
        <span className="flex items-center justify-end gap-0.5">
          {!entry.hidden && <StoryLink path={pageHref} label={r.label} className={iconBtn} />}
          {!entry.hidden && <AddToDaily id={recIdOf(id)} />}
          <EditButton id={id} entry={entry} hasCover={!!r.cover} label={r.label} />
          <RowIcons id={id} hidden={!!entry.hidden} label={r.label} />
        </span>
      </td>
    </tr>
  );
}

const iconBtn = "flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-fg/5 hover:text-text disabled:opacity-40";

/** العين (إخفاء/إظهار) والحذف في آخر الصف */
function RowIcons({ id, hidden, label }: { id: string; hidden: boolean; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const r = await fn();
      if (r.ok) router.refresh();
    });
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => setEntriesHidden([id], !hidden))}
        className={iconBtn}
        title={hidden ? "إظهار على الموقع" : "إخفاء من الموقع"}
        aria-label={hidden ? `إظهار ${label}` : `إخفاء ${label}`}
      >
        {hidden ? (
          <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-3 3.9M6.1 6.1A13 13 0 0 0 2 12c1 2.5 5 7 10 7a9.6 9.6 0 0 0 4-.9" />
          </svg>
        ) : (
          <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={async () => (await confirmDelete(1, label)) && run(() => deleteEntries([id]))}
        className={`${iconBtn} hover:text-[#F0A49E]`}
        title="حذف نهائي"
        aria-label={`حذف ${label} نهائيًا`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
        </svg>
      </button>
    </>
  );
}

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
      className={`min-h-9 whitespace-nowrap rounded-full px-3 text-xs font-semibold disabled:opacity-60 ${r && !r.ok ? "text-[#F0A49E]" : "text-gold-soft hover:bg-gold/10"}`}
    >
      {pending ? "…" : r?.ok ? "✓ في تلاوة اليوم" : r ? "تعذّر" : "+ تلاوة اليوم"}
    </button>
  );
}

// ---------- مستنية تصنيف ----------

export interface PendingRowData {
  id: string;
  title?: string;
  duration?: number;
  audioUrl?: string;
  uploadedAt?: string;
}

const mins = (s?: number) => (s ? `${Math.round(s / 60).toLocaleString("ar-EG")} د` : "—");

/** التسجيلات اللي نزلت ولسه ملهاش قسم: استماع، وتصنيف، ومسح */
export function PendingTable({ rows }: { rows: PendingRowData[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const all = rows.length > 0 && sel.size === rows.length;

  const play = (r: PendingRowData) => {
    const a = audio.current;
    if (!a || !r.audioUrl) return;
    if (playing === r.id) {
      a.pause();
      setPlaying(null);
      return;
    }
    a.src = r.audioUrl;
    a.play().catch(() => setPlaying(null));
    setPlaying(r.id);
  };

  const remove = async (ids: string[], label: string) => {
    if (!(await ask(`مسح ${label} نهائيًا؟ الملفات هتتمسح من R2 ومش هترجع.`, { confirm: "مسح نهائي", danger: true }))) return;
    start(async () => {
      const r = ids.length === 1 ? await deletePending(ids[0]) : await deletePendingMany(ids);
      setMsg(r);
      if (r.ok) {
        setSel(new Set());
        router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* مشغّل واحد للجدول كله */}
      <audio ref={audio} onEnded={() => setPlaying(null)} preload="none" className="hidden" />
      {(sel.size > 0 || msg) && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E5636B]/40 bg-[#E5636B]/[.06] p-3 text-sm">
          <b>{sel.size ? `محدد ${sel.size.toLocaleString("ar-EG")}` : ""}</b>
          {sel.size > 0 && (
            <button type="button" disabled={pending} onClick={() => remove([...sel], sel.size === 1 ? "التسجيل المحدد" : `الـ ${sel.size} تسجيلات المحددة`)} className={btnDanger}>
              {pending ? "جارٍ المسح…" : "مسح المحدد"}
            </button>
          )}
          <Msg r={msg} />
        </div>
      )}
      <div className="overflow-x-auto rounded-3xl border border-line bg-surface px-2">
        <table className="admin-table min-w-[760px]">
          <thead>
            <tr>
              <th className="w-8">
                <input type="checkbox" checked={all} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} aria-label="تحديد الكل" className={check} />
              </th>
              <th className="w-12" aria-label="استماع" />
              <th>العنوان الأصلي</th>
              <th>المصدر</th>
              <th>المدة</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={sel.has(r.id) ? "bg-[#E5636B]/[.05]" : ""}>
                <td>
                  <input
                    type="checkbox"
                    checked={sel.has(r.id)}
                    onChange={(e) =>
                      setSel((s) => {
                        const n = new Set(s);
                        if (e.target.checked) n.add(r.id);
                        else n.delete(r.id);
                        return n;
                      })
                    }
                    aria-label={`تحديد ${r.title || r.id}`}
                    className={check}
                  />
                </td>
                <td>
                  {r.audioUrl && (
                    <button
                      type="button"
                      onClick={() => play(r)}
                      aria-label={playing === r.id ? "إيقاف" : `استماع: ${r.title || r.id}`}
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-sm ${playing === r.id ? "bg-accent text-accent-ink" : "border border-line-strong hover:border-gold/60"}`}
                    >
                      {playing === r.id ? "❚❚" : "▶"}
                    </button>
                  )}
                </td>
                <td className="max-w-[420px]">
                  <span className="block truncate" dir="auto" title={r.title}>
                    {r.title || <span className="text-muted">بدون عنوان</span>}
                  </span>
                </td>
                <td className="whitespace-nowrap text-[13px]">
                  {r.id.startsWith("custom-") ? (
                    <Tag tone="gold">رفعته</Tag>
                  ) : (
                    <a href={`https://www.youtube.com/watch?v=${r.id}`} target="_blank" rel="noreferrer" className="text-gold-soft hover:underline">
                      يوتيوب ↗
                    </a>
                  )}
                </td>
                <td className="whitespace-nowrap text-[13px] text-muted">{mins(r.duration)}</td>
                <td>
                  <span className="flex items-center justify-end gap-1">
                    <button type="button" disabled={pending} onClick={() => remove([r.id], `«${r.title || r.id}»`)} className="min-h-9 rounded-full px-3 text-xs font-semibold text-[#F0A49E] hover:bg-[#E5636B]/10">
                      مسح
                    </button>
                    <ClassifyButton id={r.id} title={r.title} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
