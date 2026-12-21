"use client";

import { useState, useTransition } from "react";
import { setRadioAuto, type ActionResult } from "../../actions";
import { btnPri, card, chip } from "../../ui";

/** الإشعارات التلقائية: الإذاعة ٣ مرات في اليوم بتوقيت كل مشترك، وأحسن مقطع كل جمعة */
export function RadioAutoForm({ enabled, weekly, slots }: { enabled: boolean; weekly: boolean; slots: { at: string; label: string }[] }) {
  const [on, setOn] = useState(enabled);
  const [wk, setWk] = useState(weekly);
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const dirty = on !== enabled || wk !== weekly;

  const row = (title: string, desc: string, value: boolean, set: (v: boolean) => void) => (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold">{title}</h3>
        <button
          type="button"
          role="switch"
          aria-checked={value}
          aria-label={title}
          onClick={() => {
            set(!value);
            setR(null);
          }}
          className={chip(value)}
        >
          {value ? "شغّال" : "متوقف"}
        </button>
      </div>
      <p className="text-sm text-muted">{desc}</p>
    </div>
  );

  return (
    <section className={`${card} flex flex-col gap-5 p-5 sm:p-6`}>
      <h2 className="text-lg font-bold">الإشعارات التلقائية</h2>
      {row(
        "📻 الإذاعة",
        `كل يوم ٣ مرات: ${slots.map((s) => `${s.label} (${s.at})`).join("، ")} بتوقيت موبايل كل مشترك، حتى لو اتبعت إشعار تاني قبلها. اللي لسه موبايله مبعتش منطقته بيوصله على توقيت مكة لحد ما يفتح الموقع. الزيارات منه بتظهر في الإحصائيات باسم «إشعار الإذاعة».`,
        on,
        setOn,
      )}
      {row(
        "🎬 أكتر مقطع في الأسبوع",
        "كل جمعة الساعة ٥ العصر بتوقيت مكة: إشعار بأكتر مقطع اتشاف في آخر ٧ أيام، والضغط عليه بيفتح المقطع.",
        wk,
        setWk,
      )}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
        {r && <span className={`text-sm ${r.ok ? "text-gold-soft" : "text-[#F0A49E]"}`}>{r.message}</span>}
        <button type="button" disabled={pending || !dirty} onClick={() => start(async () => setR(await setRadioAuto(on, wk)))} className={btnPri}>
          {pending ? "جارٍ الحفظ…" : "حفظ"}
        </button>
      </div>
    </section>
  );
}
