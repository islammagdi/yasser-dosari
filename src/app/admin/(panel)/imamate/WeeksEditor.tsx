"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ImamatePrayer, ImamateWeek } from "@/types";
import { IMAMATE_PRAYER_LABELS, addDays, hijriDayLabel, hijriToIso, prayersList } from "@/lib/imamate";
import { ask } from "@/lib/confirm";
import { saveWeeks } from "../../actions";
import { Modal } from "../../Modal";
import { btnPri, btnSec, field, input, Tag } from "../../ui";
import { MONTHS, WEEK_PRAYERS, gregRange, hijriIso, hijriKey, hijriOfIso, notifyLink, shortLabel, weekRange, whenOf } from "./shared";

/** دور الشيخ في الصلاة: إمام، أو احتياطي، أو مفيش */
type Role = "imam" | "backup" | undefined;
const nextRole = (r: Role): Role => (r === undefined ? "imam" : r === "imam" ? "backup" : undefined);
const roleOf = (w: Pick<ImamateWeek, "prayers" | "backup">, p: ImamatePrayer): Role =>
  w.prayers.includes(p) ? "imam" : w.backup?.includes(p) ? "backup" : undefined;
function withRole(w: ImamateWeek, p: ImamatePrayer, r: Role): ImamateWeek {
  const prayers = WEEK_PRAYERS.filter((q) => (q === p ? r === "imam" : w.prayers.includes(q)));
  const backup = WEEK_PRAYERS.filter((q) => (q === p ? r === "backup" : (w.backup ?? []).includes(q)));
  return { from: w.from, prayers, ...(backup.length && { backup }) };
}

/** نص إشعار الفترة: الصلوات والأيام */
function weekNotice(w: ImamateWeek) {
  const iso = hijriIso(w.from);
  const last = iso ? hijriOfIso(addDays(iso, 6)) : null;
  const to = last ? `${last.d.toLocaleString("ar-EG")} ${MONTHS[last.m - 1]}` : "";
  const main = w.prayers.length ? `يؤم الشيخ صلاة ${prayersList(w.prayers)}` : "";
  const backup = w.backup?.length ? `واحتياطي في ${prayersList(w.backup)}` : "";
  return {
    title: "جدول إمامة الشيخ ياسر الدوسري",
    body: [main, backup].filter(Boolean).join("، ") + ` بالمسجد الحرام، من ${shortLabel(w.from)} إلى ${to}.`,
  };
}

const ROLE_CELL: Record<string, string> = {
  imam: "bg-accent text-accent-ink font-bold",
  backup: "border-[1.5px] border-dashed border-gold text-gold-soft font-semibold",
  none: "border border-dashed border-line-strong text-transparent hover:text-muted",
};

export function WeeksEditor({ initial, today }: { initial: ImamateWeek[]; today: string }) {
  const router = useRouter();
  const [weeks, setWeeks] = useState(() => [...initial].sort((a, b) => a.from.localeCompare(b.from)));
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [showOld, setShowOld] = useState(false);
  const [modal, setModal] = useState<ImamateWeek | "new" | null>(null);
  const timer = useRef<number | undefined>(undefined);

  // أي تغيير بيتحفظ لوحده بعد ثانية (لو دوست كذا مربع ورا بعض، بيتحفظوا مرة واحدة)
  const commit = (next: ImamateWeek[], now = false) => {
    const sorted = [...next].sort((a, b) => a.from.localeCompare(b.from));
    setWeeks(sorted);
    setStatus({ ok: true, text: "بيتحفظ…" });
    window.clearTimeout(timer.current);
    const run = async () => {
      const r = await saveWeeks(sorted);
      setStatus({ ok: r.ok, text: r.ok ? "اتحفظ ✓" : r.message });
      if (r.ok) router.refresh();
      return r.ok;
    };
    if (now) return run();
    timer.current = window.setTimeout(run, 1000);
    return Promise.resolve(true);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const rows = weeks.map((w) => ({ w, when: whenOf(hijriIso(w.from), 6, today) }));
  const past = rows.filter((r) => r.when === "past");
  const shown = showOld ? rows : rows.filter((r) => r.when !== "past" || past.indexOf(r) >= past.length - 1);
  const hidden = rows.length - shown.length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`text-[13px] ${status && !status.ok ? "text-[#F0A49E]" : "text-muted"}`} role="status">
          {status?.text ?? "دوس على أي مربع يتقلّب: إمام ← احتياطي ← فاضي، ويتحفظ لوحده."}
        </span>
        <button type="button" onClick={() => setModal("new")} className={btnPri}>
          + إضافة فترة
        </button>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-line bg-surface px-2">
        <table className="admin-table min-w-[820px]">
          <thead>
            <tr>
              <th>الفترة (من الأحد للسبت)</th>
              {WEEK_PRAYERS.map((p) => (
                <th key={p} className="text-center">
                  {IMAMATE_PRAYER_LABELS[p]}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {hidden > 0 && (
              <tr>
                <td colSpan={7} className="text-center">
                  <button type="button" onClick={() => setShowOld(true)} className="min-h-9 text-[13px] font-semibold text-gold">
                    عرض {hidden.toLocaleString("ar-EG")} فترة قديمة
                  </button>
                </td>
              </tr>
            )}
            {shown.map(({ w, when }) => (
              <tr key={w.from} className={`${when === "now" ? "bg-gold/[.06]" : ""} ${when === "past" ? "opacity-55" : ""}`}>
                <td>
                  <span className="flex flex-col gap-0.5">
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <b className="text-[15px]">{weekRange(w.from)}</b>
                      {when === "now" && <Tag tone="solid">الحالي</Tag>}
                      {when === "past" && <Tag tone="grey">عدّى</Tag>}
                    </span>
                    {hijriIso(w.from) && <span className="text-xs text-muted">{gregRange(hijriIso(w.from)!)}</span>}
                  </span>
                </td>
                {WEEK_PRAYERS.map((p) => {
                  const r = roleOf(w, p);
                  return (
                    <td key={p} className="text-center">
                      <button
                        type="button"
                        onClick={() => commit(weeks.map((x) => (x.from === w.from ? withRole(x, p, nextRole(r)) : x)))}
                        aria-label={`${IMAMATE_PRAYER_LABELS[p]}: ${r === "imam" ? "إمام" : r === "backup" ? "احتياطي" : "مش موجود"}`}
                        className={`inline-flex h-9 min-w-[72px] items-center justify-center rounded-xl px-2 text-xs transition-colors ${ROLE_CELL[r ?? "none"]}`}
                      >
                        {r === "imam" ? "إمام" : r === "backup" ? "احتياطي" : "+"}
                      </button>
                    </td>
                  );
                })}
                <td>
                  <span className="flex items-center justify-end gap-1">
                    <button type="button" onClick={() => setModal(w)} className="min-h-9 rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60">
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={async () => (await ask(`مسح فترة ${weekRange(w.from)}؟`, { confirm: "مسح", danger: true })) && commit(weeks.filter((x) => x.from !== w.from), true)}
                      className="min-h-9 px-2 text-[13px] text-muted hover:text-[#F0A49E]"
                    >
                      مسح
                    </button>
                  </span>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-muted">
                  لسه مفيش فترات. دوس «+ إضافة فترة».
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[13px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-6 rounded-md bg-accent" /> إمام
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-6 rounded-md border-[1.5px] border-dashed border-gold" /> احتياطي
        </span>
        <span>ظهر الجمعة مش هنا: الجمعة ليها تاب لوحدها.</span>
      </div>

      {modal && (
        <PeriodModal
          week={modal === "new" ? null : modal}
          suggested={nextSunday(weeks, today)}
          taken={new Set(weeks.map((w) => w.from))}
          onClose={() => setModal(null)}
          onSave={async (w, notify, replaced) => {
            const ok = await commit([...weeks.filter((x) => x.from !== w.from && x.from !== replaced), w], true);
            if (!ok) return false;
            setModal(null);
            if (notify) {
              const n = weekNotice(w);
              router.push(notifyLink(n.title, n.body));
            }
            return true;
          }}
        />
      )}
    </div>
  );
}

/** الأحد اللي بعد آخر فترة، أو الأحد الجاي */
function nextSunday(weeks: ImamateWeek[], today: string): string {
  const last = weeks.length ? hijriIso(weeks[weeks.length - 1].from) : null;
  let iso = last && last >= today ? addDays(last, 7) : today;
  while (new Date(`${iso}T12:00:00Z`).getUTCDay() !== 0) iso = addDays(iso, 1);
  return hijriKey(hijriOfIso(iso));
}

const SEG = [
  { v: undefined, label: "مش موجود", on: "bg-line text-text" },
  { v: "imam", label: "إمام", on: "bg-accent text-accent-ink" },
  { v: "backup", label: "احتياطي", on: "bg-gold/[.16] text-gold-soft shadow-[inset_0_0_0_1.5px_rgb(var(--c-gold))]" },
] as const;

function PeriodModal({
  week,
  suggested,
  taken,
  onClose,
  onSave,
}: {
  week: ImamateWeek | null;
  suggested: string;
  taken: Set<string>;
  onClose: () => void;
  onSave: (w: ImamateWeek, notify: boolean, replaced?: string) => Promise<boolean>;
}) {
  const start = (week?.from ?? suggested).split("-").map(Number);
  const [y, setY] = useState(start[0]);
  const [m, setM] = useState(start[1]);
  const [d, setD] = useState(start[2]);
  const [draft, setDraft] = useState<ImamateWeek>(week ?? { from: "", prayers: [] });
  const [notify, setNotify] = useState(!week);
  const [busy, setBusy] = useState(false);

  const iso = hijriToIso(y, m, d);
  const isSunday = iso ? new Date(`${iso}T12:00:00Z`).getUTCDay() === 0 : false;
  const from = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const clash = from !== week?.from && taken.has(from);
  const empty = !draft.prayers.length && !draft.backup?.length;
  const w: ImamateWeek = { ...draft, from };
  const n = useMemo(() => (empty || !iso ? null : weekNotice(w)), [empty, iso, w.prayers.join(), w.backup?.join(), from]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!iso || empty) return;
    setBusy(true);
    const ok = await onSave(w, notify, week?.from);
    if (!ok) setBusy(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={week ? "تعديل فترة" : "إضافة فترة"}
      sub="انقلها من إعلان الرئاسة: اختار الأحد اللي بتبدأ بيه، وعلّم دور الشيخ في كل صلاة."
      width={960}
      footer={
        <>
          <label className="me-auto flex min-h-11 items-center gap-2 text-[13px] text-[#C9D2CD]">
            <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-5 w-5 accent-[#CDAA62]" />
            افتح الإشعار جاهز بعد الحفظ
          </label>
          <button type="button" onClick={onClose} className={btnSec}>
            إلغاء
          </button>
          <button type="button" onClick={save} disabled={busy || !iso || empty} className={btnPri}>
            {busy ? "بيتحفظ…" : clash ? "احفظ مكان القديمة" : "احفظ الفترة"}
          </button>
        </>
      }
    >
      <div className="grid gap-7 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <div className={field}>
            بتبدأ يوم الأحد
            <div className="grid grid-cols-[84px_minmax(0,1fr)_100px] gap-2">
              <select value={d} onChange={(e) => setD(+e.target.value)} aria-label="اليوم" className={input}>
                {Array.from({ length: 30 }, (_, i) => i + 1).map((x) => (
                  <option key={x} value={x}>
                    {x.toLocaleString("ar-EG")}
                  </option>
                ))}
              </select>
              <select value={m} onChange={(e) => setM(+e.target.value)} aria-label="الشهر" className={input}>
                {MONTHS.map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <input type="number" value={y} onChange={(e) => setY(+e.target.value)} aria-label="السنة" className={input} />
            </div>
            <span className={`text-xs font-normal ${!iso || !isSunday || clash ? "text-[#E6B98C]" : "text-[#8FD9B0]"}`}>
              {!iso
                ? "التاريخ ده مش موجود"
                : !isSunday
                  ? `${hijriDayLabel(iso)}: ده مش يوم أحد، الفترة عادة بتبدأ الأحد`
                  : `✓ ${weekRange(from)} (${gregRange(iso)})${clash ? " · فيه فترة بالتاريخ ده، هتتبدل" : ""}`}
            </span>
          </div>
          <div className="flex flex-col">
            <span className={`${field} mb-1`}>دور الشيخ في كل صلاة</span>
            {WEEK_PRAYERS.map((p) => {
              const r = roleOf(draft, p);
              return (
                <div key={p} className="flex items-center justify-between gap-3 border-b border-line/70 py-2.5">
                  <b className="text-[15px] font-semibold">{IMAMATE_PRAYER_LABELS[p]}</b>
                  <div className="flex rounded-xl border border-line-strong bg-ink p-[3px]" role="radiogroup" aria-label={IMAMATE_PRAYER_LABELS[p]}>
                    {SEG.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        role="radio"
                        aria-checked={r === s.v}
                        onClick={() => setDraft(withRole(draft, p, s.v))}
                        className={`min-h-9 rounded-[9px] px-3 text-[13px] font-semibold transition-colors ${r === s.v ? s.on : "text-muted hover:text-text"}`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <span className={field}>هيظهر في الموقع كدا</span>
          <div className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-4">
            <span className="text-xs font-semibold text-gold">جدول الإمامة في الحرم</span>
            <b>{iso ? weekRange(from) : "—"}</b>
            <div className="flex flex-wrap gap-1.5">
              {draft.prayers.map((p) => (
                <Tag key={p} tone="solid" className="px-3 py-1 text-xs">
                  {IMAMATE_PRAYER_LABELS[p]}
                </Tag>
              ))}
              {draft.backup?.map((p) => (
                <span key={p} className="rounded-full border-[1.5px] border-dashed border-gold px-3 py-0.5 text-xs font-semibold text-gold-soft">
                  {IMAMATE_PRAYER_LABELS[p]} · احتياطي
                </span>
              ))}
              {empty && <span className="text-xs text-muted">علّم صلاة واحدة على الأقل</span>}
            </div>
            <span className="text-xs leading-5 text-muted">الاحتياطي بيظهر بخط متقطع وكلمة «احتياطي»، عشان محدش يفتكره إمام أكيد.</span>
          </div>
          {n && (
            <>
              <span className={field}>والإشعار</span>
              <div className="flex gap-2.5 rounded-2xl border border-line bg-surface p-3.5">
                <span className="h-9 w-9 shrink-0 rounded-[10px] bg-accent" />
                <div className="flex flex-col gap-0.5 text-[13px]">
                  <b>{n.title}</b>
                  <span className="text-[#C9D2CD]">{n.body}</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
