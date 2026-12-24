"use client";

import { useEffect, useRef, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { PlayIcon } from "./icons";

/**
 * الرئيسية يوم العيد وتاني يوم (data-eid): تهنئة، وملخص رمضان اللي خلص، وأحلى مقاطعه.
 * بعد اليومين الموقع بيرجع للرئيسية العادية لوحده (season.ts).
 */
export function EidHome({
  year,
  nights,
  lastNight,
  hours,
  clips,
}: {
  year: number;
  nights: number;
  lastNight: number | null;
  hours: number;
  clips: { id: string; title: string; poster?: string }[];
}) {
  const { t, toArabicDigits: ar } = useL();
  const [state, setState] = useState<"idle" | "busy" | "saved" | "error">("idle");
  const card = useRef<Promise<File> | null>(null);
  const getCard = () =>
    (card.current ??= fetch(`/eid-card.png?y=${year}`)
      .then((r) => {
        if (!r.ok) throw new Error(`eid card ${r.status}`);
        return r.blob();
      })
      .then((b) => new File([b], "eid-mubarak.png", { type: "image/png" }))
      .catch((err) => {
        card.current = null;
        throw err;
      }));

  // البطاقة بتتجهّز أول ما صفحة العيد تفتح: المتصفح بيرفض المشاركة لو الضغطة عدّى عليها وقت طويل
  useEffect(() => {
    if (document.documentElement.dataset.eid) getCard().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const download = (file: File) => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    setState("saved");
  };

  /** بطاقة التهنئة كصورة (حالة واتساب أو ستوري): بتتشارك لو الجهاز بيدعم، وإلا بتتحمّل */
  const shareCard = async () => {
    setState("busy");
    let file: File;
    try {
      file = await getCard();
    } catch {
      setState("error");
      return;
    }
    const text = t("عيدكم مبارك، تقبّل الله منا ومنكم صالح الأعمال");
    if (!navigator.canShare?.({ files: [file] })) return download(file);
    try {
      await navigator.share({ files: [file], text: `${text}\n${window.location.origin}` });
      setState("idle");
    } catch (err) {
      // قفل قايمة المشاركة: عادي. أي سبب تاني (زي إن المتصفح رفض): نحمّلها بدل كده
      if (err instanceof DOMException && err.name === "AbortError") setState("idle");
      else download(file);
    }
  };

  const stats = [
    { n: nights, label: t("ليلة للشيخ") },
    { n: hours, label: t("ساعة تلاوة") },
    { n: clips.length, label: t("مقطع") },
  ].filter((s) => s.n > 0);

  return (
    <div className="flex flex-col gap-10 sm:gap-14">
      <section className="relative isolate flex flex-col items-center gap-3 overflow-hidden rounded-[28px] border border-gold-soft/30 bg-[linear-gradient(170deg,#1E4A3C_0%,#143A2E_50%,#0F241D_100%)] px-5 py-8 text-center sm:gap-4 sm:rounded-[40px] sm:bg-[linear-gradient(115deg,#1E4A3C_0%,#143A2E_50%,#0F241D_100%)] sm:px-16 sm:py-16">
        <div aria-hidden="true" className="pattern-stars absolute inset-0 -z-10 opacity-60" />
        <div aria-hidden="true" className="absolute -top-36 left-1/2 -z-10 h-80 w-[520px] -translate-x-1/2 rounded-full bg-gold-soft/15 blur-[70px]" />
        <svg aria-hidden="true" viewBox="0 0 120 120" className="h-16 w-16 sm:h-24 sm:w-24">
          <path d="M84 96A48 48 0 1 1 72 18a38 38 0 1 0 12 78z" fill="#F3E2B8" />
        </svg>
        <span className="text-[13px] font-semibold text-gold sm:text-[15px]">{t("عيد الفطر {y}", { y: ar(year) })}</span>
        <h1 className="font-ruqaa text-[48px] font-bold leading-[1.2] text-[#F4EEE1] sm:text-8xl">
          {t("عيدكم")} <span className="text-gold-soft">{t("مبارك")}</span>
        </h1>
        <p className="font-quran text-lg leading-loose text-gold-soft sm:text-2xl">{t("تقبّل الله منا ومنكم صالح الأعمال")}</p>

        {stats.length > 0 && (
          <div className="mt-2 grid w-full max-w-[720px] gap-2 sm:mt-4 sm:gap-4" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col gap-0.5 rounded-2xl border border-gold-soft/20 bg-ink/45 px-1.5 py-3 sm:p-4">
                <span className="font-ruqaa text-3xl leading-tight text-gold-soft sm:text-[44px]">{ar(s.n)}</span>
                <span className="text-xs text-muted sm:text-sm">{s.label}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-2 flex w-full flex-col gap-2.5 sm:mt-4 sm:w-auto sm:flex-row sm:gap-3">
          {lastNight && (
            <Link
              href={`/nights/${year}/${lastNight}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-gold px-6 font-semibold text-gold-ink shadow-glow hover:bg-gold-soft"
            >
              <PlayIcon className="h-4 w-4" />
              {t("اسمع ليالي رمضان {y}", { y: ar(year) })}
            </Link>
          )}
          <button
            type="button"
            onClick={shareCard}
            disabled={state === "busy"}
            className="min-h-12 rounded-full border border-gold-soft/35 px-6 font-semibold text-text hover:bg-fg/5 disabled:opacity-60"
          >
            {state === "busy"
              ? t("بنجهّز البطاقة…")
              : state === "saved"
                ? t("✓ البطاقة اتحفظت على جهازك")
                : state === "error"
                  ? t("تعذّر تجهيز البطاقة، جرّب تاني")
                  : t("شارك بطاقة التهنئة")}
          </button>
        </div>
      </section>

      {clips.length > 0 && (
        <section className="flex flex-col gap-3 sm:gap-5">
          <div className="flex items-end justify-between gap-3">
            <h2 className="heading-4 sm:heading-3">{t("أجمل لحظات رمضان")}</h2>
            <Link href="/clips/ramadan" className="text-sm font-semibold text-gold-soft">
              {t("كل المقاطع")} ›
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6 sm:gap-4">
            {clips.slice(0, 6).map((c) => (
              <Link key={c.id} href={`/clips?c=${c.id}`} className="flex flex-col gap-1.5">
                <span className="relative block aspect-[9/16] overflow-hidden rounded-[18px] border border-line bg-raised">
                  {c.poster && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.poster} alt="" loading="lazy" className="h-full w-full object-cover" />
                  )}
                </span>
                <span className="line-clamp-2 text-[13px] font-medium">{c.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
