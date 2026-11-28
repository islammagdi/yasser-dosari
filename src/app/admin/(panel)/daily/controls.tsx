"use client";

import { useState, useTransition } from "react";
import { addDaily, addDailyPeriod, removeDaily, removeDailyPeriod, unpinDaily, type ActionResult } from "../../actions";

const field = "min-h-11 rounded-xl border border-line-strong bg-ink px-3 text-text";

export function DailyAdd() {
  const [link, setLink] = useState("");
  const [date, setDate] = useState("");
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  return (
    <section className="glass-card flex flex-col gap-3 rounded-3xl p-5 text-sm">
      <h2 className="font-display text-2xl font-bold text-gold-soft">إضافة تلاوة واحدة</h2>
      <p className="text-muted">بتدخل القائمة العامة. ولو اخترت يوم، بتتثبّت عليه كمان.</p>
      <label className="flex flex-col gap-1">
        رابط صفحة التلاوة من الموقع
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://…/fard/yt-… أو /mushaf/mushaf-018"
          dir="ltr"
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1">
        تثبيت على يوم معيّن (اختياري، بالتاريخ الميلادي)
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${field} w-52`} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || !link.trim()}
          onClick={() =>
            start(async () => {
              const res = await addDaily(link, date || undefined);
              setR(res);
              if (res.ok) {
                setLink("");
                setDate("");
              }
            })
          }
          className="min-h-11 rounded-full bg-accent px-6 font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "جارٍ الإضافة…" : "إضافة"}
        </button>
        {r && <span className={r.ok ? "text-gold-soft" : "text-[#E5636B]"}>{r.message}</span>}
      </div>
    </section>
  );
}

function Small({ label, run }: { label: string; run: () => Promise<ActionResult> }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => void (await run()))} className="min-h-10 px-3 text-[#E5636B] hover:underline disabled:opacity-50">
      {pending ? "…" : label}
    </button>
  );
}

/** فترة: من يوم لحد يوم، وكذا تلاوة بالدور */
export function DailyPeriodAdd({ today }: { today: string }) {
  const [links, setLinks] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState("");
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const count = links.split(/\s+/).filter(Boolean).length;
  const days = from && to && to >= from ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1 : 0;
  return (
    <section className="glass-card flex flex-col gap-3 rounded-3xl p-5 text-sm">
      <h2 className="font-display text-2xl font-bold text-gold-soft">تثبيت كذا تلاوة على فترة</h2>
      <p className="text-muted">مثلًا من ١ لـ ١٠ ديسمبر: الموقع يعرض التلاوات دي بالدور، كل يوم واحدة.</p>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1">
          من يوم
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${field} w-52`} />
        </label>
        <label className="flex flex-col gap-1">
          لحد يوم
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={`${field} w-52`} />
        </label>
      </div>
      <label className="flex flex-col gap-1">
        روابط التلاوات من الموقع (كل رابط في سطر، وبالترتيب اللي عايزه)
        <textarea
          value={links}
          onChange={(e) => setLinks(e.target.value)}
          rows={4}
          dir="ltr"
          placeholder={"https://…/fard/yt-…\nhttps://…/taraweeh/custom-…"}
          className={`${field} py-2`}
        />
      </label>
      {count > 0 && days > 0 && (
        <p className="text-muted">
          {count} تلاوات على {days} يوم: {days >= count ? `كل تلاوة هتظهر حوالي ${Math.floor(days / count)} مرة` : `آخر ${count - days} مش هيلحقوا يظهروا`}.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || !count || !from || !to}
          onClick={() =>
            start(async () => {
              const res = await addDailyPeriod(links, from, to);
              setR(res);
              if (res.ok) {
                setLinks("");
                setTo("");
              }
            })
          }
          className="min-h-11 rounded-full bg-accent px-6 font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "جارٍ الحفظ…" : "حفظ الفترة"}
        </button>
        {r && <span className={r.ok ? "text-gold-soft" : "text-[#E5636B]"}>{r.message}</span>}
      </div>
    </section>
  );
}

export const DailyPeriodRemove = ({ id }: { id: string }) => <Small label="مسح الفترة" run={() => removeDailyPeriod(id)} />;
export const DailyRemove = ({ id }: { id: string }) => <Small label="حذف" run={() => removeDaily(id)} />;
export const DailyUnpin = ({ date }: { date: string }) => <Small label="إلغاء التثبيت" run={() => unpinDaily(date)} />;
