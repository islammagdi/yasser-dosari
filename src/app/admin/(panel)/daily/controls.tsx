"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addDaily, addDailyPeriod, removeDaily, removeDailyPeriod, unpinDaily, type ActionResult } from "../../actions";
import { Modal } from "../../Modal";
import { btnPri, btnSec, field, input } from "../../ui";

export type DailyOption = { id: string; title: string; url: string };

/** بحث بالاسم: بيرجّع رابط التلاوة لو اتختارت من القايمة، أو النص زي ما هو (لو رابط اتلزق) */
function toLink(text: string, options: DailyOption[]) {
  return options.find((o) => o.title === text)?.url ?? text.trim();
}

function Msg({ r }: { r: ActionResult | null }) {
  return r && !r.ok ? <span className="text-sm text-[#F0A49E]">{r.message}</span> : null;
}

/** «+ ثبّت تلاوة»: بتدخل القائمة العامة، ولو اخترت يوم بتتثبّت عليه */
export function DailyAddButton({ options }: { options: DailyOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const save = () =>
    start(async () => {
      const res = await addDaily(toLink(text, options), date || undefined);
      setR(res);
      if (res.ok) {
        setText("");
        setDate("");
        setOpen(false);
        router.refresh();
      }
    });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnPri}>
        + ثبّت تلاوة
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="ثبّت تلاوة"
        sub="بتدخل القائمة العامة. ولو اخترت يوم، بتظهر في اليوم ده بالظبط."
        width={600}
        footer={
          <>
            <Msg r={r} />
            <button type="button" onClick={() => setOpen(false)} className={btnSec}>
              إلغاء
            </button>
            <button type="button" onClick={save} disabled={pending || !text.trim()} className={btnPri}>
              {pending ? "بيتحفظ…" : date ? "ثبّت على اليوم" : "ضيف للقائمة"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <label className={field}>
            التلاوة
            <input list="daily-recs" value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب اسمها واختار، أو الزق رابطها من الموقع" className={input} />
            <datalist id="daily-recs">
              {options.map((o) => (
                <option key={o.id} value={o.title} />
              ))}
            </datalist>
          </label>
          <label className={field}>
            <span>
              اليوم <span className="font-normal text-muted">(اختياري، بالتاريخ الميلادي)</span>
            </span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${input} w-56`} />
          </label>
        </div>
      </Modal>
    </>
  );
}

/** «+ فترة»: من يوم لحد يوم، وكذا تلاوة بالدور */
export function DailyPeriodButton({ today, options }: { today: string; options: DailyOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState("");
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const days = from && to && to >= from ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1 : 0;
  const titleOf = (link: string) => options.find((o) => o.url === link)?.title ?? link;

  const addOne = (text: string) => {
    const hit = options.find((o) => o.title === text);
    // لو اتلزق رابط أو كذا رابط في سطور
    const links = hit ? [hit.url] : /\/|https?:/.test(text) ? text.split(/\s+/).filter(Boolean) : [];
    if (!links.length) return setQuery(text);
    setList((l) => [...l, ...links.filter((x) => !l.includes(x))]);
    setQuery("");
  };

  const save = () =>
    start(async () => {
      const res = await addDailyPeriod(list.join("\n"), from, to);
      setR(res);
      if (res.ok) {
        setList([]);
        setTo("");
        setOpen(false);
        router.refresh();
      }
    });

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnSec}>
        + فترة
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="فترة تلاوات"
        sub="مثلًا العشر الأوائل من ذي الحجة: الموقع يعرض التلاوات دي بالدور، كل يوم واحدة."
        width={680}
        footer={
          <>
            <Msg r={r} />
            <button type="button" onClick={() => setOpen(false)} className={btnSec}>
              إلغاء
            </button>
            <button type="button" onClick={save} disabled={pending || !list.length || !days} className={btnPri}>
              {pending ? "بيتحفظ…" : "احفظ الفترة"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <label className={field}>
              من يوم
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={input} />
            </label>
            <label className={field}>
              لحد يوم
              <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={input} />
            </label>
          </div>
          <label className={field}>
            التلاوات بالترتيب
            <input
              list="daily-period-recs"
              value={query}
              onChange={(e) => addOne(e.target.value)}
              placeholder="اكتب اسم التلاوة واختار، أو الزق روابط"
              className={input}
            />
            <datalist id="daily-period-recs">
              {options.map((o) => (
                <option key={o.id} value={o.title} />
              ))}
            </datalist>
          </label>
          {list.length > 0 && (
            <ol className="flex flex-col gap-1 rounded-xl bg-ink/60 p-3 text-[13px]">
              {list.map((l, i) => (
                <li key={l} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {(i + 1).toLocaleString("ar-EG")}. {titleOf(l)}
                  </span>
                  <button type="button" onClick={() => setList(list.filter((x) => x !== l))} aria-label="شيل" className="px-2 text-muted hover:text-[#F0A49E]">
                    ×
                  </button>
                </li>
              ))}
            </ol>
          )}
          {list.length > 0 && days > 0 && (
            <p className="text-[13px] text-muted">
              {list.length.toLocaleString("ar-EG")} تلاوات على {days.toLocaleString("ar-EG")} يوم:{" "}
              {days >= list.length ? `كل تلاوة هتظهر حوالي ${Math.floor(days / list.length).toLocaleString("ar-EG")} مرة` : `آخر ${(list.length - days).toLocaleString("ar-EG")} مش هيلحقوا يظهروا`}.
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}

function Small({ label, run }: { label: string; run: () => Promise<ActionResult> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await run();
          if (r.ok) router.refresh();
        });
      }}
      className="min-h-8 shrink-0 px-2 text-xs text-muted hover:text-[#F0A49E] disabled:opacity-50"
    >
      {pending ? "…" : label}
    </button>
  );
}

export const DailyPeriodRemove = ({ id }: { id: string }) => <Small label="مسح" run={() => removeDailyPeriod(id)} />;
export const DailyRemove = ({ id }: { id: string }) => <Small label="شيل" run={() => removeDaily(id)} />;
export const DailyUnpin = ({ date }: { date: string }) => <Small label="إلغاء التثبيت" run={() => unpinDaily(date)} />;
