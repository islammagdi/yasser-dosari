"use client";

import Link from "@/lib/i18n/nav";
import { useMemo } from "react";
import { useSessionState } from "@/lib/useSessionState";
import { useL } from "@/lib/i18n/client";
import { NIGHT_PART_LABELS } from "@/lib/imamate";
import { useYearItems } from "@/lib/useYearItems";
import type { Recording } from "@/types";
import { usePlayer } from "../PlayerProvider";
import { useLongPress, useRecordingMenu } from "../RecordingMenu";
import { PauseIcon, PlayIcon } from "../icons";
import { YearNav } from "./YearNav";
import { EmptyState } from "@/components/EmptyState";

/**
 * التراويح على الموبايل: سنة سنة، وليالي الشيخ بس (من غير خانات فاضية للي مأمّهاش).
 * العشرين الأولى في شبكة، والعشر الأواخر في كارت دهبي لوحدها.
 * دوسة على الليلة بتختارها (مش بتشغّل)، وتحت الشبكة بتظهر تسجيلات الليلة دي واحدة واحدة
 * (التسليمات الأولى، والتانية، والأخيرة مع الوتر، والتهجد)، وتختار تسمع أنهي فيهم أو الليلة كلها.
 */
export function TaraweehBrowser({ items, years }: { items: Recording[]; years: number[] }) {
  const { t, lang, toArabicDigits, formatDuration, recSubtitle } = useL();
  const player = usePlayer();
  const menu = useRecordingMenu();
  const longPress = useLongPress();
  const { year, setYear, items: yearItems } = useYearItems("taraweeh", years, items);
  const [picked, setPicked] = useSessionState<number | null>("yd-taraweeh-night", null, (v) => v == null || (v >= 1 && v <= 30));

  const nights = useMemo(() => {
    const m = new Map<number, Recording[]>();
    for (const r of yearItems ?? []) if (r.night) m.set(r.night, [...(m.get(r.night) ?? []), r]);
    for (const list of m.values()) list.sort((a, b) => partRank(a) - partRank(b) || (a.date ?? "").localeCompare(b.date ?? ""));
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [yearItems]);
  const first = nights.filter(([n]) => n <= 20);
  const last = nights.filter(([n]) => n > 20);

  // الليلة المختارة: اللي دوست عليها، وإلا اللي بتسمعها دلوقتي، وإلا آخر ليلة في السنة
  const playingNight = nights.find(([, recs]) => recs.some((r) => r.id === player.current?.id))?.[0];
  const selected = nights.some(([n]) => n === picked) ? picked : playingNight ?? nights[nights.length - 1]?.[0] ?? null;

  const yLabel = year != null ? (lang === "en" ? `Ramadan ${year}` : `رمضان ${toArabicDigits(year)}`) : "";
  const count = nights.length;
  const sub = !yearItems ? t("جارٍ التحميل…") : lang === "en" ? `${count} ${count === 1 ? "night" : "nights"}` : count === 1 ? "ليلة واحدة" : count === 2 ? "ليلتين" : `${toArabicDigits(count)} ${count <= 10 ? "ليالي" : "ليلة"}`;

  const partLabel = (r: Recording) => {
    const part = r.nightPart === "witr" ? t("الوتر") : r.nightPart ? t(NIGHT_PART_LABELS[r.nightPart]) : null;
    if (r.nightPrayer === "tahajjud") return part ? `${t("التهجد")} · ${part}` : t("التهجد");
    return part ?? t("التراويح");
  };

  const cell = ([n, recs]: [number, Recording[]], big: boolean) => {
    const on = n === selected;
    const playing = recs.some((r) => r.id === player.current?.id);
    const tahajjud = recs.some((r) => r.nightPrayer === "tahajjud");
    return (
      <li key={n}>
        <button
          type="button"
          onClick={() => setPicked(n)}
          aria-pressed={on}
          aria-label={`${t("ليلة")} ${toArabicDigits(n)}`}
          className={`relative flex w-full flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#2B2F5C] to-[#141633] p-2.5 text-start text-[#F4EEE1] ${big ? "h-[92px]" : "h-[76px]"} ${
            on ? "ring-2 ring-gold ring-offset-2 ring-offset-ink" : "opacity-90"
          }`}
        >
          <span className="relative flex items-center justify-between text-[10px] font-semibold leading-3 text-[#E7CD94]">
            {t("ليلة")}
            {playing && player.isPlaying && <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E7CD94] motion-reduce:animate-none" />}
          </span>
          <span className={`relative font-bold leading-none ${big ? "text-[26px]" : "text-[22px]"}`}>{toArabicDigits(n)}</span>
          <span className="relative text-[10px] leading-3 text-[#F4EEE1]/70">
            {tahajjud ? (lang === "en" ? "Taraweeh & Tahajjud" : "تراويح وتهجد") : t("تراويح")}
          </span>
        </button>
      </li>
    );
  };

  /** تسجيلات الليلة المختارة: بتظهر تحت الشبكة اللي فيها الليلة */
  const panel = (group: [number, Recording[]][]) => {
    const entry = group.find(([n]) => n === selected);
    if (!entry) return null;
    const [n, recs] = entry;
    const nightPlaying = recs.some((r) => r.id === player.current?.id) && player.isPlaying;
    return (
      <div className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-3">
        <div className="flex items-center justify-between gap-3 pb-1">
          <p className="text-[15px] font-bold">
            {t("ليلة")} {toArabicDigits(n)}
            <span className="ms-2 text-xs font-normal text-muted">
              {lang === "en" ? `${recs.length} ${recs.length === 1 ? "recording" : "recordings"}` : recs.length === 1 ? "تسجيل واحد" : recs.length === 2 ? "تسجيلين" : `${toArabicDigits(recs.length)} تسجيلات`}
            </span>
          </p>
          {recs.length > 1 && (
            <button
              type="button"
              onClick={() => (nightPlaying ? player.toggle() : player.playQueue(recs, 0))}
              className="flex h-9 flex-none items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-[#fff] dark:text-accent-ink"
            >
              {nightPlaying ? <PauseIcon className="h-3 w-3" /> : <PlayIcon className="h-3 w-3" />}
              {nightPlaying ? t("إيقاف") : t("اسمع الليلة كلها")}
            </button>
          )}
        </div>
        <ul className="flex flex-col">
          {recs.map((r, i) => {
            const current = player.current?.id === r.id;
            const playing = current && player.isPlaying;
            const meta = [recSubtitle(r), formatDuration(r.durationSec)].filter(Boolean).join(" · ");
            return (
              <li key={r.id} className="border-t border-line first:border-0">
                <div className="flex w-full items-center gap-3 py-2.5">
                  {/* الاسم بيودّي لصفحة التلاوة، والزرار بيشغّلها */}
                  <Link
                    href={`/${r.category}/${r.id}`}
                    {...longPress(() => menu.open(r))}
                    className="flex min-w-0 flex-1 flex-col text-start select-none [-webkit-touch-callout:none]"
                  >
                    <span className={`truncate text-[15px] font-semibold leading-6 ${current ? "text-gold-soft" : ""}`}>{partLabel(r)}</span>
                    {meta && <span className="truncate text-xs text-muted">{meta}</span>}
                  </Link>
                  <button
                    type="button"
                    onClick={() => (current ? player.toggle() : player.playQueue(recs, i))}
                    aria-label={`${playing ? t("إيقاف مؤقت") : t("تشغيل")} ${partLabel(r)}`}
                    className={`grid h-11 w-11 flex-none place-items-center rounded-full border ${
                      current ? "border-accent bg-accent text-[#fff] dark:text-accent-ink" : "border-line-strong"
                    }`}
                  >
                    {playing ? <PauseIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {menu.node}
      <YearNav years={years} year={year} onYear={(y) => {
          setPicked(null);
          setYear(y);
        }} title={yLabel} sub={sub} />

      {yearItems && count === 0 && (
        <EmptyState icon="recordings" title={t("لسه مفيش تسجيلات هنا")} body={t("أول ما تتضاف هتلاقيها هنا، ولو مفعّل الإشعارات هتوصلك على طول.")} />
      )}

      {first.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[15px] font-bold">{lang === "en" ? "The first twenty nights" : "العشرين الأولى"}</h2>
          <ul className="grid grid-cols-3 gap-2">{first.map((x) => cell(x, true))}</ul>
          {panel(first)}
        </section>
      )}

      {last.length > 0 && (
        <section className="flex flex-col gap-2.5 rounded-[22px] border border-gold/45 bg-gradient-to-bl from-gold/10 to-transparent p-3.5">
          <h2 className="rtl:font-ruqaa text-[26px] font-bold leading-[1.2] text-gold-soft">{t("العشر الأواخر")}</h2>
          <ul className="grid grid-cols-4 gap-2">{last.map((x) => cell(x, false))}</ul>
          {panel(last)}
        </section>
      )}
    </div>
  );
}

/** الترتيب جوه الليلة: التراويح (الأولى ثم التانية ثم الأخيرة) وبعدها التهجد، والوتر في الآخر */
function partRank(r: Recording): number {
  const part = r.nightPart === "first" ? 0 : r.nightPart === "second" ? 1 : r.nightPart === "last" ? 2 : r.nightPart === "witr" ? 3 : 1;
  return (r.nightPrayer === "tahajjud" ? 10 : 0) + part;
}
