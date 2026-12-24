"use client";

import { useMemo, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";

export type RamadanClip = {
  id: string;
  title: string;
  tag?: string;
  poster?: string;
  year: number;
  night: number;
  /** «التراويح · التسليمات الأولى» لو معروف */
  where: string;
  createdAt: string;
};

type Filter = "all" | "first" | "middle" | "last" | "dua" | "past";

export function RamadanClips({ clips }: { clips: RamadanClip[] }) {
  const { t, toArabicDigits: ar, en } = useL();
  const [filter, setFilter] = useState<Filter>("all");
  // آخر رمضان فيه مقاطع (فلاتر العشر الأولى/الوسطى/الأواخر بتبقى عليه)
  const year = clips[0]?.year ?? 0;

  const shown = useMemo(() => {
    const cur = clips.filter((c) => c.year === year);
    switch (filter) {
      case "first":
        return cur.filter((c) => c.night <= 10);
      case "middle":
        return cur.filter((c) => c.night > 10 && c.night <= 20);
      case "last":
        return cur.filter((c) => c.night > 20);
      case "dua":
        return clips.filter((c) => /دعاء|قنوت/.test(`${c.tag ?? ""} ${c.title}`));
      case "past":
        return clips.filter((c) => c.year !== year);
      default:
        return clips;
    }
  }, [clips, filter, year]);

  // متجمعة بالليلة (والسنة، عشان الرمضانات السابقة)
  const groups = useMemo(() => {
    const m = new Map<string, RamadanClip[]>();
    for (const c of shown) m.set(`${c.year}-${c.night}`, [...(m.get(`${c.year}-${c.night}`) ?? []), c]);
    return [...m.values()];
  }, [shown]);

  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: "الكل" },
    { key: "first", label: "العشر الأولى" },
    { key: "middle", label: "العشر الوسطى" },
    { key: "last", label: "العشر الأواخر" },
    { key: "dua", label: "دعاء" },
    { key: "past", label: "رمضانات سابقة" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-6 px-4 pb-16 pt-4 sm:gap-9 sm:px-6 lg:px-10 lg:pt-8">
      <header className="flex flex-col gap-2.5">
        <h1 className="font-ruqaa text-[44px] font-bold leading-[1.15] sm:text-7xl">
          {en ? (
            <>
              <span className="text-gold-soft">Ramadan</span> <span className="text-[#F4EEE1]">clips</span>
            </>
          ) : (
            <>
              <span className="text-gold-soft">مقاطع</span> <span className="text-[#F4EEE1]">رمضان</span>
            </>
          )}
        </h1>
        <p className="max-w-[620px] text-[15px] leading-relaxed text-muted sm:text-[17px]">{t("لحظات قصيرة من كل ليلة، جاهزة لحالة واتساب وستوري إنستجرام.")}</p>
        <Link href="/clips" className="self-start text-sm font-semibold text-gold-soft hover:underline">
          {t("كل المقتطفات من غير رمضان")} ›
        </Link>
      </header>

      {clips.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">{t("مقاطع رمضان هتنزل هنا بعد أول ليلة.")}</p>
      ) : (
        <>
          <div role="tablist" aria-label={t("تصفية المقاطع")} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={`min-h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold ${
                  filter === f.key ? "bg-gold text-gold-ink" : "border border-line bg-surface text-text hover:border-line-strong"
                }`}
              >
                {t(f.label)}
              </button>
            ))}
          </div>

          {groups.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">{t("مفيش مقاطع هنا لسه.")}</p>
          ) : (
            groups.map((g) => (
              <section key={`${g[0].year}-${g[0].night}`} className="flex flex-col gap-3">
                <div className="flex items-end justify-between">
                  <h2 className="heading-4 sm:heading-3">
                    {t("ليلة {n}", { n: ar(g[0].night) })}
                    <span className="ms-2 text-base font-normal text-muted">{t("رمضان {y}", { y: ar(g[0].year) })}</span>
                    {g === groups[0] && filter === "all" && (
                      <span className="ms-2 inline-block rounded-full bg-gold/15 px-2.5 py-0.5 align-middle text-xs font-semibold text-gold-soft">{t("أحدث ليلة")}</span>
                    )}
                  </h2>
                  <Link href={`/nights/${g[0].year}/${g[0].night}`} className="text-[13px] font-semibold text-gold-soft">
                    {t("صفحة الليلة")} ›
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4 lg:grid-cols-6">
                  {g.map((c) => (
                    <Link key={c.id} href={`/clips?c=${c.id}&ramadan=${c.year}`} className="flex flex-col gap-1.5">
                      <span className="relative block aspect-[9/16] overflow-hidden rounded-[18px] border border-line bg-raised">
                        {c.poster && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.poster} alt="" loading="lazy" className="h-full w-full object-cover" />
                        )}
                      </span>
                      <span className="line-clamp-2 text-[13px] font-medium leading-normal">{c.title}</span>
                    </Link>
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}
