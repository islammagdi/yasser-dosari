"use client";

import { EmptyState } from "./EmptyState";

import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { useEffect, useMemo, useState } from "react";
import type { LectureType, Recording } from "@/types";
import { LECTURE_TYPE_LABELS, } from "@/lib/categories";
import { normalizeArabic, } from "@/lib/format";
import { matchesSearch, searchTerms } from "@/lib/search";
import { useFavorites } from "@/lib/useFavorites";
import { useKhatma } from "@/lib/useKhatma";
import { usePlayer } from "./PlayerProvider";
import { RecordingCard } from "./RecordingCard";
import { SearchIcon } from "./icons";
import { newestAdded } from "@/lib/sort";

interface Props {
  items: Recording[];
  searchable?: boolean;
  /** تابات بالسنين الهجرية (الفروض والتراويح) */
  yearTabs?: boolean;
  /** تقسيم السنة لشهور هجرية (الفروض) */
  groupByMonth?: boolean;
  /** ترقيم برقم السورة أو الليلة (المصحف والتراويح) */
  numbered?: boolean;
  /** المضاف حديثًا الأول (التراويح والخطب والدروس والنادرة) */
  newest?: boolean;
  /** فلتر خطب الجمعة والدروس (المحاضرات) */
  typeFilter?: boolean;
  /** عنوان الصفحة: لو موجود بيظهر h1 والبحث جنبه في نفس الصف */
  title?: string;
  /** تابات بالنسخ لو القسم فيه أكتر من تسجيل (المصحف) */
  versionTabs?: boolean;
  /** حاجة إضافية تحت العنوان والفلاتر، زي متابعة الختمة */
  extra?: React.ReactNode;
  /** خانة "عرض الكل" في آخر الشبكة (الرئيسية) — بتظهر من sm وطالع */
  more?: { href: string; label: string; remaining: number };
  /** الكروت على الموبايل صفوف أفقية بدل شبكة عمودين (الرئيسية) */
  mobileRows?: boolean;
  /**
   * الأقسام الكبيرة (الفروض والتراويح): الصفحة بتبعت أحدث سنة بس في items،
   * وباقي السنين بتتجاب من السيرفر لما الزائر يفتحها، والبحث بيدوّر في كل السنين من السيرفر.
   */
  yearSource?: { category: string; years: number[] };
}
type TypeValue = LectureType | "all";

const TYPE_OPTIONS: { value: TypeValue; label: string }[] = [
  { value: "all", label: "الكل" },
  { value: "khutbah", label: "خطب الجمعة" },
  { value: "lesson", label: "دروس دينية" },
];

interface Group {
  key: string;
  title?: string;
  items: Recording[];
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="max-w-full overflow-x-auto">
      <div role="group" aria-label={label} className="glass-card inline-flex gap-1 rounded-full p-1">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(o.value)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-5 text-[15px] transition-colors ${
               active ? "bg-accent font-semibold text-accent-ink" : "text-muted hover:bg-fg/5 hover:text-text"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function RecordingList({
  items,
  searchable = false,
  yearTabs = false,
  groupByMonth = false,
  numbered = false,
  newest = false,
  typeFilter = false,
  title,
  versionTabs = false,
  extra,
  more,
  mobileRows = false,
  yearSource,
}: Props) {
  const { t, toArabicDigits, hijriMonthName } = useL();
  const { current, isPlaying, playQueue } = usePlayer();
  const fav = useFavorites();
  const khatma = useKhatma();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<TypeValue>("all");
  const [year, setYear] = useState<number | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const versionOf = (r: Recording) => r.versionLabel ?? "المصحف المرتل"; // بيتترجم وقت العرض
  const versions = useMemo(() => (versionTabs ? Array.from(new Set(items.map(versionOf))) : []), [items, versionTabs]);
  const activeVersion = versions.length > 1 ? version ?? versions[0] : null;

  const years = useMemo(
    () =>
      yearSource?.years ??
      Array.from(new Set(items.map((r) => r.hijriYear).filter((y): y is number => !!y))).sort((a, b) => b - a),
    [items, yearSource],
  );
  // الافتراضي: أحدث سنة
  const activeYear = yearTabs ? year ?? years[0] ?? null : null;

  // ---- السنين اللي بتتجاب من السيرفر (yearSource) ----
  const [byYear, setByYear] = useState<Record<number, Recording[]>>(() =>
    yearSource && years[0] != null ? { [years[0]]: items } : {},
  );
  const [loadingYear, setLoadingYear] = useState(false);
  useEffect(() => {
    if (!yearSource || activeYear == null || byYear[activeYear]) return;
    let alive = true;
    setLoadingYear(true);
    fetch(`/api/years/${yearSource.category}/${activeYear}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => alive && setByYear((m) => ({ ...m, [activeYear]: d.items ?? [] })))
      .catch(() => {})
      .finally(() => alive && setLoadingYear(false));
    return () => {
      alive = false;
    };
  }, [yearSource, activeYear, byYear]);

  // البحث في كل السنين (من السيرفر)، بعد ما الزائر يبطّل كتابة بشوية
  const [remote, setRemote] = useState<Recording[] | null>(null);
  useEffect(() => {
    if (!yearSource) return;
    const q = query.trim();
    if (q.length < 2) {
      setRemote(null);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}&category=${yearSource.category}`)
        .then((r) => r.json())
        .then((d) => alive && setRemote(d.groups?.[0]?.items ?? []))
        .catch(() => alive && setRemote([]));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, yearSource]);

  const searchingAll = !!yearSource && remote !== null;
  const source = useMemo(
    () => (!yearSource ? items : searchingAll ? remote ?? [] : activeYear != null ? byYear[activeYear] ?? [] : items),
    [yearSource, items, searchingAll, remote, activeYear, byYear],
  );

  const groups = useMemo<Group[]>(() => {
    const q = normalizeArabic(query);
    let list = source.filter((r) => {
      if (activeYear != null && !searchingAll && r.hijriYear !== activeYear) return false;
      if (activeVersion != null && versionOf(r) !== activeVersion) return false;
      if (type !== "all" && r.lectureType !== type) return false;
      if (q && !matchesSearch(r, searchTerms(query))) return false;
      return true;
    });

    if (newest) list = newestAdded(list);
    else if (numbered) list = [...list].sort((a, b) => (a.surah ?? a.night ?? 0) - (b.surah ?? b.night ?? 0));
    // جوه الشهر: الأحدث الأول (آخر يوم فوق)، وجوه اليوم الواحد بترتيب الصلوات (الفجر ثم المغرب ثم العشاء)
    if (groupByMonth) {
      const order = { fajr: 0, maghrib: 1, isha: 2, jumuah: 3, eid: 4, istisqa: 5, kusuf: 6, khusuf: 7 } as const;
      list = [...list].sort(
        (a, b) => (b.hijriDay ?? 0) - (a.hijriDay ?? 0) || (a.prayer ? order[a.prayer] : 0) - (b.prayer ? order[b.prayer] : 0),
      );
    }

    // وقت البحث: النتايج كلها في شبكة واحدة من غير تقسيم الشهور، عشان متتفرقش
    if (!groupByMonth || q) return list.length ? [{ key: "all", items: list }] : [];

    const byMonth = new Map<number, Recording[]>();
    for (const r of list) {
      const m = r.hijriMonth ?? 0;
      byMonth.set(m, [...(byMonth.get(m) ?? []), r]);
    }
    // الشهور: الأحدث الأول (ذو الحجة فوق ومحرم آخر حاجة)، والشهر غير المحدد في الآخر خالص
    return Array.from(byMonth.entries())
      .sort(([a], [b]) => (a === 0 ? 1 : b === 0 ? -1 : b - a))
      .map(([m, recs]) => ({ key: `m-${m}`, title: hijriMonthName(m) || t("شهر غير محدد"), items: recs }));
}, [source, searchingAll, query, type, activeYear, activeVersion, numbered, newest, groupByMonth, hijriMonthName, t]);

  // قايمة التشغيل = كل اللي ظاهر بنفس ترتيب العرض
  const queue = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const filtered = !!query || type !== "all";
  const hasFilters = typeFilter || (yearTabs && years.length > 0 && activeYear != null) || activeVersion != null;

  const filters = hasFilters && (
    <div className="flex min-w-0 flex-wrap gap-3">
      {yearTabs && years.length > 0 && activeYear != null && (
        <Segmented
          label={t("السنة الهجرية")}
          value={activeYear}
          onChange={setYear}
          options={years.map((y) => ({ value: y, label: t("{y} هـ", { y: toArabicDigits(y) }) }))}
        />
      )}
      {typeFilter && <Segmented label={t("نوع المحاضرة")} value={type} onChange={setType} options={TYPE_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))} />}
      {activeVersion != null && (
        <Segmented label={t("النسخة")} value={activeVersion} onChange={setVersion} options={versions.map((v) => ({ value: v, label: t(v) }))} />
      )}
    </div>
  );

  const search = searchable && (
    <label className="relative w-full sm:w-72">
      <span className="sr-only">{t("ابحث في القسم")}</span>
      <SearchIcon className="pointer-events-none absolute start-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("ابحث بالسورة أو العنوان")}
        className="glass-card min-h-12 w-full rounded-full pe-5 ps-11 text-base text-text transition-colors placeholder:text-muted/70 focus:border-gold/60"
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-6">
      {title ? (
        <>
          {/* العنوان والبحث في صف واحد، والفلاتر تحتهم */}
          <div className="flex flex-wrap items-center justify-between gap-4">
<h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">{t(title)}</h1>
            {search}
          </div>
          {filters}
          {extra}
        </>
      ) : (
        (filters || search) && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            {filters}
            {search}
          </div>
        )
      )}
      {queue.length === 0 ? (
        loadingYear ? (
          <p className="rounded-3xl border border-dashed border-line-strong px-6 py-12 text-center text-muted">{t("جارٍ التحميل…")}</p>
        ) : filtered ? (
          <EmptyState icon="search" title={t("لا توجد نتائج")} body={t("جرّب كلمة أخرى أو غيّر التصفية.")} />
        ) : (
          <EmptyState icon="recordings" title={t("لا توجد تسجيلات هنا بعد")} />
        )
      ) : (
        <div className="flex flex-col gap-10">
          {filtered && <p className="-mb-6 px-1 text-sm text-muted">{t("عدد النتائج:")} {toArabicDigits(queue.length)}</p>}
          {groups.map((g, gi) => (
            <section key={g.key} aria-label={g.title} className="flex flex-col gap-4">
              {g.title && (
                <div className="flex items-center gap-4 px-1">
                  <h3 className="font-display text-2xl font-bold text-gold-soft">{g.title}</h3>
                  <span aria-hidden className="h-px flex-1 bg-gradient-to-l ltr:bg-gradient-to-r from-gold/30 to-transparent" />
                </div>
              )}
              <ul className={`grid sm:grid-cols-3 sm:gap-3 lg:grid-cols-5 ${mobileRows ? "grid-cols-1 gap-1" : "grid-cols-2 gap-2"}`}>
                {g.items.map((r) => {
                  const i = queue.indexOf(r);
                  return (
                    <RecordingCard
                      key={r.id}
                      recording={r}
                      position={numbered ? r.surah ?? r.night ?? i + 1 : undefined}
                      badge={r.lectureType ? LECTURE_TYPE_LABELS[r.lectureType] : undefined}
                      badgeTone={r.lectureType}
                      isCurrent={current?.id === r.id}
                      isPlaying={isPlaying}
                      onPlay={() => playQueue(queue, i)}
                      favorite={fav.isFavorite(r.id)}
                      listened={r.category === "mushaf" && !!r.surah && khatma.isDone(r.surah)}
                      onToggleFavorite={() => fav.toggle(r.id)}
                      row={mobileRows}
                    />
                  );
                })}
                {more && gi === groups.length - 1 && (
                  <li className="hidden p-2 sm:block">
                    <Link
                      href={more.href}
                      className="flex aspect-video flex-col items-center justify-center gap-1.5 rounded-2xl border border-line-strong p-4 text-center transition-colors hover:border-gold/50 hover:bg-fg/[0.03]"
                    >
                      {more.remaining > 0 && (
                        <span dir="ltr" className="font-display text-3xl font-bold leading-tight text-text">
                          +{toArabicDigits(more.remaining)}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-gold">
                        {more.label}
                        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
                          <path className="flip-ltr" d="M19 12H5M11 18l-6-6 6-6" />
                        </svg>
                      </span>
                    </Link>
                  </li>
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}