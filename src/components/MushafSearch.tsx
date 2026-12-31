"use client";

import { useBackClose } from "@/lib/useBackClose";
import { useEffect, useMemo, useRef, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link, { useRouter } from "@/lib/i18n/nav";
import type { SurahInfo } from "@/lib/api/quranText";
import { normalizeArabic } from "@/lib/format";
import { juzOf, readHref } from "@/lib/quranParts";
import { quranSkeleton, searchQuran, type AyahHit } from "@/lib/quranSearch";
import { AYAH_COUNTS } from "@/lib/wirdJuz";
import { STAR } from "./HomeMobile";

const RECENT_KEY = "yd-quran-searches";
const MAX_RECENT = 8;

/** «روح على طول»: أماكن الناس بتدوّر عليها كتير */
const QUICK: { label: string; s: number; a: number }[] = [
  { label: "آية الكرسي", s: 2, a: 255 },
  { label: "خواتيم البقرة", s: 2, a: 285 },
  { label: "أول الكهف", s: 18, a: 1 },
  { label: "سورة الملك", s: 67, a: 1 },
];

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

const num = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));

/**
 * تاب المصحف على الموبايل: البحث في الآيات (زي التصميم).
 * فاضي: تلميح «١٨:١٠»، آخر بحث، وروح على طول. بنتايج: الآيات (الكلمة متعلّمة) والسور.
 */
export function MushafSearch({ surahs, onClose }: { surahs: SurahInfo[]; onClose: () => void }) {
  const l = useL();
  const { t, toArabicDigits, surahName, en } = l;
  const router = useRouter();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"ayahs" | "surahs">("ayahs");
  const [recent, setRecent] = useState<string[]>([]);
  const [res, setRes] = useState<{ q: string; hits: AyahHit[]; total: number } | "loading" | "error" | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useBackClose(true, onClose);
  useEffect(() => {
    setRecent(readRecent());
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const query = q.trim();

  // «١٨:١٠» أو «18/10» أو «يوسف ٤»: روح للآية على طول
  const ref = useMemo(() => {
    const m = query.match(/^([0-9٠-٩]{1,3})\s*[:：/.\-]\s*([0-9٠-٩]{1,3})$/);
    let s = 0;
    let a = 0;
    if (m) {
      s = num(m[1]);
      a = num(m[2]);
    } else {
      const m2 = query.match(/^(.+?)\s+([0-9٠-٩]{1,3})$/);
      if (m2) {
        const name = normalizeArabic(m2[1]).replace(/^سوره\s*/, "");
        const hit = surahs.find((x) => normalizeArabic(x.name) === name || surahName(x.n).toLowerCase() === m2[1].trim().toLowerCase());
        if (hit) {
          s = hit.n;
          a = num(m2[2]);
        }
      }
    }
    return s >= 1 && s <= 114 && a >= 1 && a <= AYAH_COUNTS[s - 1] ? { s, a } : null;
  }, [query, surahs, surahName]);

  const surahHits = useMemo(() => {
    const n = normalizeArabic(query).replace(/^سوره\s*/, "");
    if (!n) return [];
    const latin = (v: string) => v.toLowerCase().replace(/[-'’ʼ\s]/g, "");
    return surahs.filter((s) => normalizeArabic(s.name).includes(n) || String(s.n) === n || latin(surahName(s.n)).includes(latin(query)));
  }, [query, surahs, surahName]);

  useEffect(() => {
    if (quranSkeleton(query).length < 2 || ref) {
      setRes(null);
      return;
    }
    setRes("loading");
    let alive = true;
    const timer = window.setTimeout(() => {
      searchQuran(query)
        .then((r) => alive && setRes({ q: query, ...r }))
        .catch(() => alive && setRes("error"));
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, ref]);

  const remember = () => {
    gotoAyahSoon();
    if (!query) return;
    const next = [query, ...recent.filter((x) => x !== query)];
    setRecent(next.slice(0, MAX_RECENT));
    writeRecent(next);
  };
  const forget = (x: string | null) => {
    const next = x === null ? [] : recent.filter((y) => y !== x);
    setRecent(next);
    writeRecent(next);
  };

  const ayahCount = typeof res === "object" && res ? res.total : 0;
  const plural = (n: number, one: string, many: string) => (en ? (n === 1 ? one : many) : n >= 3 && n <= 10 ? many : one);
  const ayahWord = (n: number) => plural(n, t("آية"), t("آيات"));

  return (
    <div className="flex flex-col">
      <header className="flex items-center gap-1.5 px-2.5 pb-2 pt-3">
        <button type="button" onClick={onClose} aria-label={t("رجوع")} className="grid h-11 w-11 flex-none place-items-center rounded-full">
          <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="ltr:rotate-180">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (ref) {
              remember();
              router.push(readHref(ref.s, ref.a));
              gotoAyahSoon();
            }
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
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("كلمة من آية، أو سورة ورقم")}
            aria-label={t("ابحث في المصحف")}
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
      </header>

      {!query ? (
        <div className="flex flex-col gap-6 px-4 pt-2">
          <p className="flex items-center gap-2.5 rounded-[18px] border border-dashed border-gold/45 px-3.5 py-3 text-[13px] leading-5">
            <span dir="ltr" className="flex-none rounded-lg border border-line bg-surface px-2 py-0.5 text-xs font-bold tabular-nums">
              {en ? "18:10" : "١٨:١٠"}
            </span>
            {t("اكتب رقم السورة والآية وتروح لها على طول")}
          </p>

          {recent.length > 0 && (
            <section className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">{t("آخر بحث")}</h2>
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
            <h2 className="text-sm font-bold">{t("روح على طول")}</h2>
            <ul className="grid grid-cols-2 gap-2">
              {QUICK.map((x) => (
                <li key={x.label}>
                  <Link href={readHref(x.s, x.a)} onClick={gotoAyahSoon} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface px-3.5 py-3">
                    <b className="text-sm leading-5">{t(x.label)}</b>
                    <span className="text-[11px] font-semibold leading-4 text-gold">
                      {surahName(x.s)} {toArabicDigits(x.a)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5 px-4 pt-1" aria-live="polite">
          {ref ? (
            <Link
              href={readHref(ref.s, ref.a)}
              onClick={remember}
              className="flex items-center gap-3 rounded-[18px] border border-gold/50 bg-surface px-3.5 py-3"
            >
              <StarNum n={ref.s} />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-[15px] leading-[21px]">{t("روح لسورة {s}، الآية {a}", { s: surahName(ref.s), a: toArabicDigits(ref.a) })}</b>
                <span className="text-xs leading-4 text-muted">
                  {t("الجزء")} {toArabicDigits(juzOf(ref.s, ref.a))}
                </span>
              </span>
              <Chevron />
            </Link>
          ) : (
            <>
              <div role="tablist" className="flex gap-2">
                {(
                  [
                    ["ayahs", t("الآيات"), ayahCount],
                    ["surahs", t("السور"), surahHits.length],
                  ] as const
                ).map(([k, label, n]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    onClick={() => setTab(k)}
                    className={`h-9 rounded-full border px-4 text-[13px] ${tab === k ? "border-accent bg-accent font-bold text-[#fff] dark:text-accent-ink" : "border-line bg-surface font-semibold"}`}
                  >
                    {label} {res !== "loading" || k === "surahs" ? toArabicDigits(n) : ""}
                  </button>
                ))}
              </div>

              {tab === "ayahs" && surahHits.slice(0, 1).map(surahHit)}
              {tab === "surahs" &&
                (surahHits.length ? (
                  surahHits.map(surahHit)
                ) : (
                  <p className="py-10 text-center text-sm text-muted">{t("مفيش سورة بالاسم ده.")}</p>
                ))}

              {tab === "ayahs" && (
                <>
                  {res === "loading" && <p className="py-6 text-center text-sm text-muted">{t("جارٍ البحث…")}</p>}
                  {res === "error" && <p className="py-6 text-center text-sm text-muted">{t("البحث مشتغلش. جرّب تاني.")}</p>}
                  {res === null && quranSkeleton(query).length < 2 && <p className="py-6 text-center text-sm text-muted">{t("اكتب حرفين على الأقل")}</p>}
                  {typeof res === "object" && res && res.total === 0 && (
                    <div className="flex flex-col items-center gap-1.5 py-10 text-center">
                      <b className="text-[15px]">{t("مفيش آيات فيها «{x}»", { x: res.q })}</b>
                      <span className="text-[13px] text-muted">{t("جرّب كلمة تانية، أو من غير «ال»")}</span>
                    </div>
                  )}
                  {typeof res === "object" && res && res.hits.length > 0 && (
                    <ol className="flex flex-col">
                      {res.hits.map((h) => (
                        <li key={`${h.surah}:${h.ayah}`} className="border-b border-line">
                          <Link href={readHref(h.surah, h.ayah)} onClick={remember} className="flex flex-col gap-1.5 py-3.5">
                            <span className="flex items-center justify-between text-[11px] font-bold leading-4">
                              <span className="text-gold">
                                {surahName(h.surah)} · {t("الآية")} {toArabicDigits(h.ayah)}
                              </span>
                              <span className="flex items-center gap-0.5 text-muted">
                                {t("افتحها")}
                                <Chevron small />
                              </span>
                            </span>
                            <Highlighted text={h.text} q={res.q} />
                          </Link>
                        </li>
                      ))}
                    </ol>
                  )}
                  {typeof res === "object" && res && res.total > res.hits.length && (
                    <p className="pb-2 text-center text-xs text-muted">
                      {t("بيظهر أول")} {toArabicDigits(res.hits.length)} {t("نتيجة. زوّد كلمة عشان تضيّق البحث.")}
                    </p>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );

  function surahHit(s: SurahInfo) {
    const q = query;
    const onOpen = remember;
    const n = s.ayahs || AYAH_COUNTS[s.n - 1];
    const name = en ? surahName(s.n) : s.name;
    const at = en ? -1 : normalizeArabic(name).indexOf(normalizeArabic(q).replace(/^سوره\s*/, ""));
    return (
      <Link key={s.n} href={`/quran/${s.n}`} onClick={onOpen} className="flex items-center gap-3 rounded-[18px] border border-gold/50 bg-surface px-3.5 py-3">
        <StarNum n={s.n} />
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="truncate text-[15px] leading-[21px]">
            {t("سورة")} {at >= 0 ? <mark className="rounded bg-gold/25 px-0.5 text-inherit">{name}</mark> : name}
          </b>
          <span className="text-xs leading-4 text-muted">
            {s.type ? `${t(s.type)} · ` : ""}
            {toArabicDigits(n)} {ayahWord(n)} · {t("الجزء")} {toArabicDigits(juzOf(s.n, 1))}
          </span>
        </span>
        <Chevron />
      </Link>
    );
  }
}

function StarNum({ n }: { n: number }) {
  const { toArabicDigits } = useL();
  return (
    <span className="relative grid h-[34px] w-[34px] flex-none place-items-center">
      <svg aria-hidden viewBox="0 0 24 24" className="absolute inset-0 h-full w-full text-gold">
        <path d={STAR} fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
      </svg>
      <span className="relative text-[11px] font-bold text-gold-soft">{toArabicDigits(n)}</span>
    </span>
  );
}

function Chevron({ small }: { small?: boolean }) {
  const s = small ? 12 : 18;
  return (
    <svg aria-hidden width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-muted rtl:rotate-180">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

/** نص الآية والكلمات اللي فيها البحث متعلّمة (المطابقة على هيكل الكلمة، فممكن تعدّي على كلمتين) */
function Highlighted({ text, q }: { text: string; q: string }) {
  const parts = useMemo(() => {
    const words = text.split(/\s+/).filter(Boolean);
    for (const waw of [false, true]) {
      const target = quranSkeleton(q, waw);
      const skel = words.map((w) => quranSkeleton(w, waw));
      const joined = skel.join("");
      const marks = new Set<number>();
      let from = 0;
      let at: number;
      while (target && (at = joined.indexOf(target, from)) !== -1) {
        let pos = 0;
        skel.forEach((s, i) => {
          if (pos < at + target.length && pos + s.length > at) marks.add(i);
          pos += s.length;
        });
        from = at + target.length;
      }
      if (marks.size) return words.map((w, i) => ({ w, on: marks.has(i) }));
    }
    return words.map((w) => ({ w, on: false }));
  }, [text, q]);
  return (
    <span dir="rtl" lang="ar" className="line-clamp-3 font-quran text-[21px] leading-[2]">
      {parts.map((p, i) => (
        <span key={i}>
          {p.on ? <mark className="rounded-md bg-gold/25 px-0.5 text-inherit">{p.w}</mark> : p.w}{" "}
        </span>
      ))}
    </span>
  );
}

/** لو صفحة السورة مفتوحة أصلًا (نفس الرابط وبيتغيّر الـ # بس)، القارئ مبيعرفش لوحده إن الآية اتغيّرت */
function gotoAyahSoon() {
  window.setTimeout(() => window.dispatchEvent(new Event("yd-goto-ayah")), 80);
}
