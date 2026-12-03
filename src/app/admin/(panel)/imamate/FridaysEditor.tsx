"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { ImamateFriday } from "@/types";
import { addDays, hijriDayLabel, hijriToIso } from "@/lib/imamate";
import { ask } from "@/lib/confirm";
import { saveFridays } from "../../actions";
import { Modal } from "../../Modal";
import { btnPri, btnSec, chip, field, input, Tag } from "../../ui";
import { MONTHS, gregRange, hijriIso, hijriKey, hijriOfIso, labelOf, notifyLink, shortLabel, whenOf } from "./shared";

/** جُمَع الشيخ: خطيب وإمام، أو احتياطي */
export function FridaysEditor({ initial, today }: { initial: ImamateFriday[]; today: string }) {
  const router = useRouter();
  const [list, setList] = useState(() => [...initial].sort((a, b) => a.date.localeCompare(b.date)));
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [modal, setModal] = useState<ImamateFriday | "new" | null>(null);
  const [showOld, setShowOld] = useState(false);

  const commit = async (next: ImamateFriday[]) => {
    const sorted = [...next].sort((a, b) => a.date.localeCompare(b.date));
    setList(sorted);
    setStatus({ ok: true, text: "بيتحفظ…" });
    const r = await saveFridays(sorted);
    setStatus({ ok: r.ok, text: r.ok ? "اتحفظ ✓" : r.message });
    if (r.ok) router.refresh();
    return r.ok;
  };

  const rows = list.map((f) => ({ f, when: whenOf(hijriIso(f.date), 0, today) }));
  const firstNext = rows.find((r) => r.when !== "past")?.f.date;
  const past = rows.filter((r) => r.when === "past");
  const shown = showOld ? rows : rows.filter((r) => r.when !== "past" || past.indexOf(r) >= past.length - 2);
  const hidden = rows.length - shown.length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`text-[13px] ${status && !status.ok ? "text-[#F0A49E]" : "text-muted"}`} role="status">
          {status?.text ?? "الجمعة اللي جاية بتظهر في الرئيسية قبلها بأسبوع."}
        </span>
        <button type="button" onClick={() => setModal("new")} className={btnPri}>
          + إضافة جمعة
        </button>
      </div>
      <div className="overflow-x-auto rounded-3xl border border-line bg-surface px-2">
        <table className="admin-table min-w-[640px]">
          <thead>
            <tr>
              <th>الجمعة</th>
              <th>دور الشيخ</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {hidden > 0 && (
              <tr>
                <td colSpan={3} className="text-center">
                  <button type="button" onClick={() => setShowOld(true)} className="min-h-9 text-[13px] font-semibold text-gold">
                    عرض {hidden.toLocaleString("ar-EG")} جمعة قديمة
                  </button>
                </td>
              </tr>
            )}
            {shown.map(({ f, when }) => (
              <tr key={f.date} className={when === "past" ? "opacity-55" : f.date === firstNext ? "bg-gold/[.06]" : ""}>
                <td>
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <b className="text-[15px]">{labelOf(f.date)}</b>
                    {f.date === firstNext && <Tag tone="solid">الجاية</Tag>}
                    {when === "past" && <Tag tone="grey">عدّت</Tag>}
                  </span>
                </td>
                <td>
                  {f.backup ? (
                    <span className="rounded-full border-[1.5px] border-dashed border-gold px-3 py-0.5 text-xs font-semibold text-gold-soft">احتياطي</span>
                  ) : (
                    <Tag tone="solid" className="px-3 py-1 text-xs">
                      خطيب وإمام
                    </Tag>
                  )}
                </td>
                <td>
                  <span className="flex items-center justify-end gap-1">
                    <button type="button" onClick={() => setModal(f)} className="min-h-9 rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60">
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={async () => (await ask(`مسح ${labelOf(f.date)}؟`, { confirm: "مسح", danger: true })) && commit(list.filter((x) => x.date !== f.date))}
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
                <td colSpan={3} className="py-8 text-center text-muted">
                  لسه مفيش جُمَع. دوس «+ إضافة جمعة».
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modal && (
        <FridayModal
          friday={modal === "new" ? null : modal}
          today={today}
          onClose={() => setModal(null)}
          onSave={async (f, notify, replaced) => {
            const ok = await commit([...list.filter((x) => x.date !== f.date && x.date !== replaced), f]);
            if (!ok) return false;
            setModal(null);
            if (notify && !f.backup) router.push(notifyLink("الشيخ يخطب الجمعة", `الشيخ ياسر الدوسري يخطب ويؤم صلاة الجمعة يوم ${shortLabel(f.date)} في المسجد الحرام.`));
            return true;
          }}
        />
      )}
    </div>
  );
}

/** الجُمَع الجاية (هجري) من النهارده */
function nextFridays(today: string, count: number): string[] {
  let iso = today;
  while (new Date(`${iso}T12:00:00Z`).getUTCDay() !== 5) iso = addDays(iso, 1);
  return Array.from({ length: count }, (_, i) => hijriKey(hijriOfIso(addDays(iso, i * 7))));
}

function FridayModal({
  friday,
  today,
  onClose,
  onSave,
}: {
  friday: ImamateFriday | null;
  today: string;
  onClose: () => void;
  onSave: (f: ImamateFriday, notify: boolean, replaced?: string) => Promise<boolean>;
}) {
  const options = useMemo(() => nextFridays(today, 6), [today]);
  const [date, setDate] = useState(friday?.date ?? options[0]);
  const [other, setOther] = useState(!!friday && !options.includes(friday.date));
  const [backup, setBackup] = useState(!!friday?.backup);
  const [notify, setNotify] = useState(!friday);
  const [busy, setBusy] = useState(false);
  const [y, m, d] = date.split("-").map(Number);
  const iso = hijriToIso(y, m, d);
  const isFriday = iso ? new Date(`${iso}T12:00:00Z`).getUTCDay() === 5 : false;
  const set = (yy: number, mm: number, dd: number) => setDate(`${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`);

  const save = async () => {
    if (!iso || !isFriday) return;
    setBusy(true);
    const ok = await onSave({ date, ...(backup && { backup: true }) }, notify, friday?.date);
    if (!ok) setBusy(false);
  };

  const role = (on: boolean, title: string, sub: string, pick: () => void) => (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={pick}
      className={`flex flex-1 flex-col gap-1 rounded-2xl px-4 py-3.5 text-start ${on ? "bg-gold/[.12] shadow-[inset_0_0_0_1.5px_rgb(var(--c-gold))]" : "border border-line-strong bg-ink"}`}
    >
      <span className="flex items-center gap-2">
        <span className={`h-4 w-4 rounded-full ${on ? "border-[5px] border-gold" : "border-[1.5px] border-muted"}`} />
        <b className="text-[15px]">{title}</b>
      </span>
      <span className="ps-6 text-xs text-muted">{sub}</span>
    </button>
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={friday ? "تعديل جمعة" : "إضافة جمعة"}
      sub="الجمعة ليها خطبة، فبتتسجل لوحدها"
      width={640}
      footer={
        <>
          {!backup && (
            <label className="me-auto flex min-h-11 items-center gap-2 text-[13px] text-[#C9D2CD]">
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-5 w-5 accent-[#CDAA62]" />
              افتح الإشعار جاهز بعد الحفظ
            </label>
          )}
          <button type="button" onClick={onClose} className={btnSec}>
            إلغاء
          </button>
          <button type="button" onClick={save} disabled={busy || !iso || !isFriday} className={btnPri}>
            {busy ? "بيتحفظ…" : "احفظ"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className={field}>
          أنهي جمعة؟
          <div className="flex flex-wrap gap-2">
            {options.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => {
                  setDate(o);
                  setOther(false);
                }}
                className={chip(!other && date === o)}
              >
                {shortLabel(o)}
              </button>
            ))}
            <button type="button" onClick={() => setOther(true)} className={chip(other)}>
              تاريخ تاني…
            </button>
          </div>
          {other && (
            <div className="grid grid-cols-[84px_minmax(0,1fr)_100px] gap-2">
              <select value={d} onChange={(e) => set(y, m, +e.target.value)} aria-label="اليوم" className={input}>
                {Array.from({ length: 30 }, (_, i) => i + 1).map((x) => (
                  <option key={x} value={x}>
                    {x.toLocaleString("ar-EG")}
                  </option>
                ))}
              </select>
              <select value={m} onChange={(e) => set(y, +e.target.value, d)} aria-label="الشهر" className={input}>
                {MONTHS.map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <input type="number" value={y} onChange={(e) => set(+e.target.value, m, d)} aria-label="السنة" className={input} />
            </div>
          )}
          <span className={`text-xs font-normal ${iso && isFriday ? "text-[#8FD9B0]" : "text-[#E6B98C]"}`}>
            {!iso ? "التاريخ ده مش موجود" : isFriday ? `✓ ${hijriDayLabel(iso)} (${gregRange(iso, 0)})` : `${hijriDayLabel(iso)}: ده مش يوم جمعة`}
          </span>
        </div>
        <div className={field}>
          دور الشيخ
          <div className="flex flex-col gap-2.5 sm:flex-row" role="radiogroup" aria-label="دور الشيخ">
            {role(!backup, "خطيب وإمام", "بيخطب ويصلي بالناس الجمعة", () => setBackup(false))}
            {role(backup, "احتياطي", "موجود لو الإمام الأساسي اتعذّر", () => setBackup(true))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
