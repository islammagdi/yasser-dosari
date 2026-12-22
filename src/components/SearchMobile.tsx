"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useL } from "@/lib/i18n/client";
import Link, { useRouter } from "@/lib/i18n/nav";
import type { Category, Recording } from "@/types";
import { normalizeArabic } from "@/lib/format";
import { SURAH_NAMES, SURAH_NAMES_EN } from "@/lib/quran";
import { usePlayer } from "./PlayerProvider";
import { coverWords } from "./TextCover";
import { CATEGORY_TONES } from "./libraryTones";
import { STAR } from "./HomeMobile";
import { PauseIcon, PlayIcon } from "./icons";
import { useGoBack } from "./MobileBack";

export interface SearchSurah {
  n: number;
  /** عدد الصلوات (مش المصحف) اللي السورة دي فيها */
  prayers: number;
  mushaf: Recording | null;
}
export interface SearchClip {
  id: string;
  title: string;
  tag?: string;
  description?: string;
  poster?: string;
}
export interface BrowseTile {
  key: string;
  href: string;
  label: string;
  count: number;
  /** «١١٤ سورة» بدل العدد لو موجود */
  countLabel?: string;
  tone: string;
}

const RECENT_KEY = "yd-searches";
const MAX_RECENT = 8;
const PREVIEW = 6;
/** اقتراحات ثابتة: أكتر حاجات الناس بتدوّر عليها */
const SUGGEST = ["سورة الرحمن", "سورة الكهف", "الفجر", "ليلة ٢٧", "خطبة الجمعة", "سورة يوسف", "سورة ق", "سورة الملك"];

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}
function writeRecent(list: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, MAX_RECENT)));
  } catch {}
}

type Tab = "all" | "surah" | "recs" | "clips";

/**
 * البحث الشامل على الموبايل (زي التصميم):
 * فاضي: آخر بحث، اقتراحات، وتصفّح الأقسام. بنتايج: كارت السورة، والتلاوات، والمقتطفات، بتبويبات فوق.
 */
export function SearchMobile({ surahs, clips, browse }: { surahs: SearchSurah[]; clips: SearchClip[]; browse: BrowseTile[] }) {
  const l = useL();
  const { t, toArabicDigits, en } = l;
  const router = useRouter();
  const goBack = useGoBack();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [recent, setRecent] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>("all");
  const [res, setRes] = useState<{ q: string; items: Recording[]; total: number } | "loading" | "error" | null>(null);
  const [showAll, setShowAll] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRecent(readRecent());
    if (!q) input.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const query = q.trim();
  const norm = normalizeArabic(query).replace(/^سوره\s*/, "");

  // السورة: لو البحث اسم سورة (أو جزء من اسمها، ٣ حروف على الأقل)
  const surah = useMemo(() => {
    if (norm.length < 2) return null;
    const lat = (s: string) => s.toLowerCase().replace(/[-'’ʼ\s]/g, "");
    const i = SURAH_NAMES.findIndex((name, k) => {
      const ar = normalizeArabic(name);
      return ar === norm || (norm.length >= 3 && ar.startsWith(norm)) || lat(SURAH_NAMES_EN[k] ?? "") === lat(query);
    });
    return i >= 0 ? surahs.find((s) => s.n === i + 1) ?? { n: i + 1, prayers: 0, mushaf: null } : null;
  }, [norm, query, surahs]);

  const clipHits = useMemo(() => {
    if (norm.length < 2) return [];
    return clips.filter((c) => normalizeArabic(`${c.title} ${c.tag ?? ""} ${c.description ?? ""}`).includes(norm));
  }, [norm, clips]);

  // التلاوات من نفس API البحث (بعد ربع ثانية من آخر حرف)، والرابط بيتحدّث عشان يتشارك
  useEffect(() => {
    const timer = window.setTimeout(async () => {
      router.replace(query ? `/search?q=${encodeURIComponent(query)}` : "/search", { scroll: false });
      if (query.length < 2) {
        setRes(null);
        return;
      }
      setRes("loading");
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!r.ok) throw new Error(String(r.status));
        const data = (await r.json()) as { groups: { slug: Category; total: number; items: Recording[] }[] };
        // المصحف في الآخر: كارت السورة فوق بيغطيه
        const order: Category[] = ["fard", "taraweeh", "rare", "lectures", "mushaf"];
        const groups = [...data.groups].sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
        setRes({ q: query, items: groups.flatMap((g) => g.items), total: groups.reduce((n, g) => n + g.total, 0) });
        setShowAll(false);
      } catch {
        setRes("error");
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, router]);

  const remember = (x = query) => {
    if (!x) return;
    const next = [x, ...recent.filter((y) => y !== x)];
    setRecent(next.slice(0, MAX_RECENT));
    writeRecent(next);
  };
  const forget = (x: string | null) => {
    const next = x === null ? [] : recent.filter((y) => y !== x);
    setRecent(next);
    writeRecent(next);
  };

  const recs = typeof res === "object" && res ? res : null;
  const counts = { surah: surah ? 1 : 0, recs: recs?.total ?? 0, clips: clipHits.length };
  const nothing = recs && !recs.total && !surah && !clipHits.length;

  return (
    <div className="flex flex-col pb-4">
      <header className="flex items-center gap-2.5 px-4 pb-2 pt-3.5">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            remember();
            input.current?.blur();
          }}
          className={`flex h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-full border bg-surface pe-2 ps-4 ${query ? "border-accent" : "border-line"}`}
        >
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="flex-none text-muted">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={input}
            type="search"
            enterKeyHint="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setTab("all");
            }}
            placeholder={t("سورة، صلاة، تاريخ، خطبة…")}
            aria-label={t("ابحث في كل التلاوات")}
            className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none placeholder:font-normal placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button type="button" onClick={() => (setQ(""), input.current?.focus())} aria-label={t("امسح")} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-raised">
              <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          )}
        </form>
        <button
          type="button"
          onClick={() => goBack("/")}
          className="h-11 flex-none px-1 text-sm font-bold text-gold"
        >
          {t("إلغاء")}
        </button>
      </header>

      {!query ? (
        <div className="flex flex-col gap-6 px-4 pt-2">
          {recent.length > 0 && (
            <section className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold">{t("آخر بحث")}</h2>
                <button type="button" onClick={() => forget(null)} className="h-8 text-xs font-semibold text-gold">
                  {t("امسح الكل")}
                </button>
              </div>
              <ul>
                {recent.map((x) => (
                  <li key={x} className="flex h-12 items-center gap-3">
                    <button type="button" onClick={() => setQ(x)} className="flex min-w-0 flex-1 items-center gap-3 self-stretch text-start">
                      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="flex-none text-muted">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 7v5l3 2" />
                      </svg>
                      <span className="truncate text-sm">{x}</span>
                    </button>
                    <button type="button" onClick={() => forget(x)} aria-label={t("امسح «{x}»", { x })} className="grid h-9 w-9 flex-none place-items-center text-muted">
                      <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="text-[17px] font-bold">{t("اقتراحات")}</h2>
            <div className="flex flex-wrap gap-2">
              {SUGGEST.map((x) => (
                <button key={x} type="button" onClick={() => setQ(t(x))} className="h-10 rounded-full border border-line bg-surface px-4 text-[13px] font-semibold">
                  {t(x)}
                </button>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-[17px] font-bold">{t("تصفّح")}</h2>
            <ul className="grid grid-cols-2 gap-2.5">
              {browse.map((b) => (
                <li key={b.key}>
                  <Link href={b.href} className={`relative flex h-[72px] flex-col justify-end overflow-hidden rounded-2xl bg-gradient-to-br px-3 py-2.5 text-[#F4EEE1] shadow-float ${b.tone}`}>
                    <svg aria-hidden viewBox="0 0 80 80" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full opacity-[0.14]">
                      <g fill="none" stroke="#E7CD94" strokeWidth=".5">
                        <path d="M20 20h40v40H20z" />
                        <path d="M40 11.7 68.3 40 40 68.3 11.7 40z" />
                      </g>
                    </svg>
                    <b className="relative text-[15px] leading-5">{t(b.label)}</b>
                    <span className="relative text-[11px] leading-4 text-[#F4EEE1]/70">{b.countLabel ? t(b.countLabel, { n: toArabicDigits(b.count) }) : toArabicDigits(b.count)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <div className="flex flex-col gap-5 pt-1" aria-live="polite">
          <div role="tablist" className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(
              [
                ["all", t("الكل"), -1],
                ["surah", t("السورة"), counts.surah],
                ["recs", t("تلاوات"), counts.recs],
                ["clips", t("مقتطفات"), counts.clips],
              ] as const
            )
              .filter(([k, , n]) => k === "all" || n > 0)
              .map(([k, label, n]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  onClick={() => setTab(k)}
                  className={`h-9 flex-none rounded-full border px-4 text-[13px] ${tab === k ? "border-accent bg-accent font-bold text-[#fff] dark:text-accent-ink" : "border-line bg-surface font-semibold"}`}
                >
                  {label}
                  {n >= 0 ? ` ${toArabicDigits(n)}` : ""}
                </button>
              ))}
          </div>

          {(tab === "all" || tab === "surah") && surah && <SurahCard s={surah} onOpen={() => remember()} />}

          {(tab === "all" || tab === "recs") && (
            <section className="flex flex-col gap-1 px-4">
              {res === "loading" && <p className="py-6 text-center text-sm text-muted">{t("جارٍ البحث…")}</p>}
              {res === "error" && <p className="py-6 text-center text-sm text-muted">{t("البحث مشتغلش. جرّب تاني.")}</p>}
              {query.length < 2 && <p className="py-6 text-center text-sm text-muted">{t("اكتب حرفين على الأقل")}</p>}
              {recs && recs.items.length > 0 && (
                <>
                  <div className="flex items-center justify-between pb-1">
                    <h2 className="text-[17px] font-bold">{t("تلاوات")}</h2>
                    {tab === "all" && recs.items.length > PREVIEW && (
                      <button type="button" onClick={() => setTab("recs")} className="text-xs font-semibold text-gold">
                        {t("الـ{n} كلها", { n: toArabicDigits(recs.total) })}
                      </button>
                    )}
                  </div>
                  <ul className="flex flex-col">
                    {(tab === "all" ? recs.items.slice(0, PREVIEW) : showAll ? recs.items : recs.items.slice(0, 30)).map((r) => (
                      <RecRow key={r.id} r={r} q={recs.q} onOpen={() => remember()} />
                    ))}
                  </ul>
                  {tab === "recs" && !showAll && recs.items.length > 30 && (
                    <button type="button" onClick={() => setShowAll(true)} className="mt-2 h-11 self-center rounded-full border border-line px-5 text-sm font-semibold">
                      {t("عرض")} {toArabicDigits(recs.items.length - 30)} {t("نتيجة أخرى")}
                    </button>
                  )}
                  {recs.total > recs.items.length && tab === "recs" && (
                    <p className="pt-2 text-center text-xs text-muted">{t("زوّد كلمة عشان تضيّق البحث")}</p>
                  )}
                </>
              )}
            </section>
          )}

          {(tab === "all" || tab === "clips") && clipHits.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="px-4 text-[17px] font-bold">{t("مقتطفات")}</h2>
              <ul className={tab === "clips" ? "grid grid-cols-3 gap-2 px-4" : "flex gap-2.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"}>
                {clipHits.map((c) => (
                  <li key={c.id} className={tab === "clips" ? "" : "w-[100px] flex-none"}>
                    <Link href={`/clips?c=${c.id}`} onClick={() => remember()} className="flex flex-col gap-1.5">
                      <span className="relative aspect-[10/16] overflow-hidden rounded-2xl bg-gradient-to-br from-[#1E4A3C] to-[#0F2A21]">
                        {c.poster && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.poster} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                        )}
                        <span className="absolute bottom-2 start-2 grid h-7 w-7 place-items-center rounded-full bg-[#F4EEE1]/90 text-[#0F2A21]">
                          <PlayIcon className="h-3 w-3" />
                        </span>
                      </span>
                      <span className="line-clamp-2 text-xs leading-4">{c.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {nothing && (
            <div className="flex flex-col items-center gap-1.5 px-6 py-12 text-center">
              <b className="text-[15px]">{t("مفيش نتايج لـ«{x}»", { x: recs!.q })}</b>
              <span className="text-[13px] text-muted">{t("جرّب كلمة تانية، أو اسم سورة، أو تاريخ زي «٢٧ رمضان»")}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );

  function SurahCard({ s, onOpen }: { s: SearchSurah; onOpen: () => void }) {
    const p = usePlayer();
    const cur = s.mushaf && p.current?.id === s.mushaf.id;
    const name = en ? SURAH_NAMES_EN[s.n - 1] : SURAH_NAMES[s.n - 1];
    return (
      <div className="relative mx-4 flex items-center gap-3.5 overflow-hidden rounded-3xl bg-[linear-gradient(160deg,#6B5121_0%,#4A3815_55%,#2E220C_100%)] px-4 py-3.5 text-[#F4EEE1] shadow-[0_20px_40px_-24px_rgba(46,34,12,.9)]">
        <Link href={`/surah/${s.n}`} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3.5">
          <span className="relative grid h-[52px] w-[52px] flex-none place-items-center">
            <svg aria-hidden viewBox="0 0 24 24" className="absolute inset-0 h-full w-full text-[#E7CD94]">
              <path d={STAR} fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
            </svg>
            <b className="relative text-base text-[#E7CD94]">{toArabicDigits(s.n)}</b>
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[11px] font-semibold leading-[15px] text-[#E7CD94]">{t("سورة")}</span>
            <span className="truncate text-[34px] leading-[1.15] rtl:font-ruqaa ltr:text-2xl ltr:font-bold">{name}</span>
            {s.prayers > 0 && (
              <span className="text-xs leading-4 text-[#F4EEE1]/75">
                {t(s.prayers >= 3 && s.prayers <= 10 ? "الشيخ قرأها في {n} صلوات" : "الشيخ قرأها في {n} صلاة", { n: toArabicDigits(s.prayers) })}
              </span>
            )}
          </span>
        </Link>
        {s.mushaf && (
          <button
            type="button"
            onClick={() => (cur ? p.toggle() : p.playQueue([s.mushaf!], 0))}
            aria-label={`${t("اسمع")} ${t("سورة")} ${name}`}
            className="grid h-12 w-12 flex-none place-items-center rounded-full bg-[#E7CD94] text-[#2A1E08]"
          >
            {cur && p.isPlaying ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
          </button>
        )}
      </div>
    );
  }
}

/** صف تلاوة في النتايج: غلاف نصي، العنوان، والسطر التاني بالكلمة متعلّمة، وزرار تشغيل */
function RecRow({ r, q, onOpen }: { r: Recording; q: string; onOpen: () => void }) {
  const l = useL();
  const { t, recTitle, recSubtitle, formatDuration } = l;
  const p = usePlayer();
  const cur = p.current?.id === r.id;
  const sub = [recSubtitle(r), r.durationSec ? formatDuration(r.durationSec) : ""].filter(Boolean).join(" · ");
  return (
    <li className="flex items-center gap-3 py-2">
      <Link href={`/${r.category}/${r.id}`} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3">
        <span className={`relative grid h-11 w-11 flex-none place-items-center overflow-hidden rounded-xl bg-gradient-to-br text-[#F4EEE1] ${CATEGORY_TONES[r.category] ?? CATEGORY_TONES.fard}`}>
          {r.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.imageUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <span className="max-w-full truncate px-0.5 text-[11px] leading-none rtl:font-ruqaa ltr:text-[10px] ltr:font-bold">{coverWords(r, l).word}</span>
          )}
        </span>
        <span className="flex min-w-0 flex-col">
          <b className={`truncate text-sm leading-5 ${cur ? "text-gold-soft" : ""}`}>
            <Mark text={recTitle(r)} q={q} />
          </b>
          {sub && (
            <span className="truncate text-xs leading-4 text-muted">
              <Mark text={sub} q={q} />
            </span>
          )}
        </span>
      </Link>
      <button
        type="button"
        onClick={() => (cur ? p.toggle() : p.playQueue([r], 0))}
        aria-label={`${cur && p.isPlaying ? t("إيقاف") : t("تشغيل")} ${recTitle(r)}`}
        className={`grid h-10 w-10 flex-none place-items-center rounded-full border ${cur ? "border-accent bg-accent text-[#fff] dark:text-accent-ink" : "border-line"}`}
      >
        {cur && p.isPlaying ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
      </button>
    </li>
  );
}

/** بيعلّم كل كلمة من البحث جوه النص (بيتجاهل التشكيل والهمزات زي البحث نفسه) */
function Mark({ text, q }: { text: string; q: string }) {
  const terms = normalizeArabic(q)
    .replace(/^سوره\s*/, "")
    .split(/\s+/)
    .filter((x) => x.length >= 2);
  if (!terms.length) return <>{text}</>;
  // بنطابق كلمة كلمة في النص الأصلي (بعد التطبيع) عشان نحافظ على شكله
  const words = text.split(/(\s+)/);
  return (
    <>
      {words.map((w, i) => {
        const n = normalizeArabic(w);
        const hit = n.length > 0 && terms.some((x) => n.includes(x));
        return hit ? (
          <mark key={i} className="rounded bg-gold/25 px-0.5 text-inherit">
            {w}
          </mark>
        ) : (
          <span key={i}>{w}</span>
        );
      })}
    </>
  );
}
