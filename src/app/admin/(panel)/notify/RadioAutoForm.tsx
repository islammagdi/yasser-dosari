"use client";

import { useState, useTransition } from "react";
import { setRadioAuto, type ActionResult } from "../../actions";
import type { RadioEvery } from "@/lib/push/radio";
import { btnPri, card, chip } from "../../ui";

const EVERY: { v: RadioEvery; label: string }[] = [
  { v: 1, label: "كل يوم" },
  { v: 2, label: "يوم ويوم" },
  { v: 3, label: "كل ٣ أيام" },
];

/** إشعار الإذاعة التلقائي: تشغيل/إيقاف وكل كام يوم */
export function RadioAutoForm({ enabled, every, slots }: { enabled: boolean; every: RadioEvery; slots: { at: string; label: string }[] }) {
  const [on, setOn] = useState(enabled);
  const [ev, setEv] = useState<RadioEvery>(every);
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const dirty = on !== enabled || ev !== every;

  return (
    <section className={`${card} flex flex-col gap-4 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">📻 إشعار الإذاعة التلقائي</h2>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={() => {
            setOn(!on);
            setR(null);
          }}
          className={chip(on)}
        >
          {on ? "شغّال" : "متوقف"}
        </button>
      </div>
      <p className="text-sm text-muted">
        إشعار يدعو الناس يسمعوا الإذاعة، والميعاد بيلف بين: {slots.map((s) => `${s.label} (${s.at})`).join("، ")} بتوقيت مكة.
        مبيتبعتش لو فيه إشعار تاني اتبعت في آخر ٢٠ ساعة، ولا في يوم فيه إمامة للشيخ. الجمعة بيتبعت دايمًا لو مفيش حاجة تانية.
      </p>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="كل كام يوم">
        {EVERY.map((x) => (
          <button
            key={x.v}
            type="button"
            role="radio"
            aria-checked={ev === x.v}
            onClick={() => {
              setEv(x.v);
              setR(null);
            }}
            className={chip(ev === x.v)}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
        {r && <span className={`text-sm ${r.ok ? "text-gold-soft" : "text-[#F0A49E]"}`}>{r.message}</span>}
        <button type="button" disabled={pending || !dirty} onClick={() => start(async () => setR(await setRadioAuto(on, ev)))} className={btnPri}>
          {pending ? "جارٍ الحفظ…" : "حفظ"}
        </button>
      </div>
    </section>
  );
}
