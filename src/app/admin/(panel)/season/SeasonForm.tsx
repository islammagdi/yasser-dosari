"use client";

import { useState, useTransition } from "react";
import type { SeasonMode } from "@/lib/season";
import { saveSeason, type ActionResult } from "../../actions";

const OPTIONS: { value: SeasonMode; title: string; desc: string }[] = [
  { value: "auto", title: "تلقائي (المقترح)", desc: "يقلب لرمضان أول يوم رمضان، ويوم العيد وتاني يوم يعرض صفحة العيد، وبعدها يرجع للعادي. بتقويم أم القرى." },
  { value: "ramadan", title: "رمضان لكل الناس", desc: "شغّله دلوقتي، مثلًا قبل رمضان بيومين. هيفضل كده لحد ما ترجّعه." },
  { value: "regular", title: "عادي لكل الناس", desc: "اقفل شكل رمضان حتى لو احنا في رمضان، مثلًا لو حصلت مشكلة." },
];

export function SeasonForm({ initial }: { initial: SeasonMode }) {
  const [mode, setMode] = useState(initial);
  const [r, setR] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label="وضع رمضان" className="flex flex-col gap-3">
        {OPTIONS.map((o) => {
          const on = mode === o.value;
          return (
            <label
              key={o.value}
              className={`flex cursor-pointer items-start gap-4 rounded-3xl border p-5 transition-colors ${on ? "border-gold bg-gold/[.08]" : "border-line bg-surface hover:border-line-strong"}`}
            >
              <input
                type="radio"
                name="season"
                value={o.value}
                checked={on}
                onChange={() => {
                  setMode(o.value);
                  setR(null);
                }}
                className="mt-1 h-5 w-5 accent-[#CDAA62]"
              />
              <span className="flex flex-col gap-1">
                <b className="text-base font-semibold">{o.title}</b>
                <span className="text-sm leading-7 text-muted">{o.desc}</span>
              </span>
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          disabled={pending || mode === initial}
          onClick={() => start(async () => setR(await saveSeason(mode)))}
          className="min-h-11 rounded-full bg-accent px-8 font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
        >
          {pending ? "جارٍ الحفظ…" : "حفظ"}
        </button>
        <a href="/?season=ramadan" target="_blank" rel="noopener" className="text-sm font-semibold text-gold-soft underline-offset-4 hover:underline">
          معاينة شكل رمضان ›
        </a>
        <a href="/?season=eid" target="_blank" rel="noopener" className="text-sm font-semibold text-gold-soft underline-offset-4 hover:underline">
          معاينة العيد ›
        </a>
        {r && <span className={`text-sm ${r.ok ? "text-gold-soft" : "text-[#E5636B]"}`}>{r.message}</span>}
      </div>
    </div>
  );
}
