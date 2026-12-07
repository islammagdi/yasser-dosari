"use client";

import { useMemo } from "react";
import { useL } from "@/lib/i18n/client";
import { useYearItems } from "@/lib/useYearItems";
import type { Recording } from "@/types";
import { usePlayer } from "../PlayerProvider";
import { useLongPress, useRecordingMenu } from "../RecordingMenu";
import { YearNav } from "./YearNav";

/**
 * التراويح على الموبايل: سنة سنة، وليالي الشيخ بس (من غير خانات فاضية للي مأمّهاش).
 * العشرين الأولى في شبكة، والعشر الأواخر في كارت دهبي لوحدها.
 * دوسة على الليلة بتشغّل كل تسجيلاتها ورا بعض (تراويح ثم تهجد).
 */
export function TaraweehBrowser({ items, years }: { items: Recording[]; years: number[] }) {
  const { t, lang, toArabicDigits } = useL();
  const player = usePlayer();
  const menu = useRecordingMenu();
  const longPress = useLongPress();
  const { year, setYear, items: yearItems } = useYearItems("taraweeh", years, items);

  const nights = useMemo(() => {
    const m = new Map<number, Recording[]>();
    for (const r of yearItems ?? []) if (r.night) m.set(r.night, [...(m.get(r.night) ?? []), r]);
    for (const list of m.values()) list.sort((a, b) => (a.nightPrayer === "tahajjud" ? 1 : 0) - (b.nightPrayer === "tahajjud" ? 1 : 0) || (a.date ?? "").localeCompare(b.date ?? ""));
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [yearItems]);
  const first = nights.filter(([n]) => n <= 20);
  const last = nights.filter(([n]) => n > 20);

  const yLabel = year != null ? (lang === "en" ? `Ramadan ${year} AH` : `رمضان ${toArabicDigits(year)} هـ`) : "";
  const count = nights.length;
  const sub = !yearItems ? t("جارٍ التحميل…") : lang === "en" ? `${count} ${count === 1 ? "night" : "nights"}` : count === 1 ? "ليلة واحدة" : count === 2 ? "ليلتين" : `${toArabicDigits(count)} ${count <= 10 ? "ليالي" : "ليلة"}`;

  const cell = ([n, recs]: [number, Recording[]], big: boolean) => {
    const current = recs.some((r) => r.id === player.current?.id);
    const tahajjud = recs.some((r) => r.nightPrayer === "tahajjud");
    return (
      <li key={n}>
        <button
          type="button"
          onClick={() => (current ? player.toggle() : player.playQueue(recs, 0))}
          {...longPress(() => menu.open(recs[0]))}
          aria-label={`${t("ليلة")} ${toArabicDigits(n)}`}
          className={`relative flex w-full flex-col justify-between overflow-hidden rounded-2xl select-none [-webkit-touch-callout:none] bg-gradient-to-br from-[#2B2F5C] to-[#141633] p-2.5 text-start text-[#F4EEE1] ${big ? "h-[92px]" : "h-[76px]"} ${
            current ? "ring-2 ring-gold ring-offset-2 ring-offset-ink" : ""
          }`}
        >
          <span aria-hidden className="pattern-stars absolute inset-0 opacity-20" />
          <span className="relative text-[10px] font-semibold leading-3 text-[#E7CD94]">{t("ليلة")}</span>
          <span className={`relative font-bold leading-none ${big ? "text-[26px]" : "text-[22px]"}`}>{toArabicDigits(n)}</span>
          <span className="relative text-[10px] leading-3 text-[#F4EEE1]/70">
            {tahajjud ? (lang === "en" ? "Taraweeh & Tahajjud" : "تراويح وتهجد") : t("تراويح")}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {menu.node}
      <YearNav years={years} year={year} onYear={setYear} title={yLabel} sub={sub} />

      {yearItems && count === 0 && (
        <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">{t("لا توجد تسجيلات هنا بعد.")}</p>
      )}

      {first.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[15px] font-bold">{lang === "en" ? "The first twenty nights" : "العشرين الأولى"}</h2>
          <ul className="grid grid-cols-3 gap-2">{first.map((x) => cell(x, true))}</ul>
        </section>
      )}

      {last.length > 0 && (
        <section className="flex flex-col gap-2.5 rounded-[22px] border border-gold/45 bg-gradient-to-bl from-gold/10 to-transparent p-3.5">
          <h2 className="font-display text-[26px] font-bold leading-8 text-gold-soft">{t("العشر الأواخر")}</h2>
          <ul className="grid grid-cols-4 gap-2">{last.map((x) => cell(x, false))}</ul>
        </section>
      )}
    </div>
  );
}
