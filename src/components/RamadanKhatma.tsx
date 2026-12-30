"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useL } from "@/lib/i18n/client";
import { useWird } from "@/lib/useWird";
import { ask } from "@/lib/confirm";
import type { Recording } from "@/types";
import { usePlayer } from "./PlayerProvider";
import { buildQueue, EDITION_KEY, editionOf, MURATTAL, WirdCard } from "./WirdCard";
import { PlayIcon } from "./icons";
import { RAMADAN_KHATMA_TYPES, khatmaName } from "@/lib/khatmaTypes";

/** شكل النجمة الثمانية (۞ علامة الحزب في المصحف) في مربع ٢٤×٢٤ */
const STAR24 = "M12 2.2l2.9 2.9h4v4L21.8 12l-2.9 2.9v4h-4L12 21.8l-2.9-2.9h-4v-4L2.2 12l2.9-2.9v-4h4z";
/** نفس النجمة في مربع ٢٠٠×٢٠٠ (الكبيرة اللي جوه المشهد) */
const STAR200 = "M100 22l23 23h32v32l23 23-23 23v32h-32l-23 23-23-23H45v-32l-23-23 23-23V45h32z";

/**
 * بانر ختمة رمضان: تاني أهم حاجة في رمضان بعد التلاوات، فهو أول حاجة بعد الهيرو.
 * - الكلام: «اختم القرآن بصوت الشيخ»، و٣٠ نجمة (جزء لكل ليلة) بتتملى مع اللي خلص، وزرار ورد الليلة.
 * - المشهد: مصحف مفتوح على رحلة، والنجمة الكبيرة فوقه (إطارها بيتملى بنسبة الختمة).
 * - المنطق كله من useWird (نفس خطة «الورد»)، والتشغيل بنفس طابور WirdCard.
 * - «خطة الختمة والتذكير» بتفتح نافذة فيها كارت الورد (التذكير، والنسخة، والحفظ…)، فالصفحة متطولش.
 */
export function RamadanKhatma({ items, year, tonight }: { items: Recording[]; year: number; tonight: number }) {
  const { t, toArabicDigits, dailyAmountLabel } = useL();
  const w = useWird();
  const p = usePlayer();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  // نوع الختمة اللي هيختاره قبل ما يبدأ
  const [pick, setPick] = useState<number>(30);

  const isRamadan = !!w.plan?.ramadan;
  const notStarted = isRamadan && !!w.daysUntil && w.daysUntil > 0;
  // اختار ختمة قبل رمضان: الاختيار بيبدأ على نوعها، وتقدر تغيّره لحد أول ليلة
  const planDays = isRamadan ? w.plan!.days : null;
  useEffect(() => {
    if (planDays) setPick(planDays);
  }, [planDays]);
  const changing = notStarted && pick !== planDays;
  // عدد الأيام (للنجوم): الخطة لو بدأت، أو اللي مختاره دلوقتي (قبل ما يبدأ، أو وهو بيغيّر قبل رمضان)
  const days = isRamadan && !notStarted ? w.plan!.days : pick;
  const done = isRamadan ? w.doneCount : 0;
  const currentIdx = isRamadan && w.portion && !notStarted ? w.portion.index : -1;
  const juzTonight = currentIdx >= 0 ? currentIdx + 1 : Math.max(1, Math.min(days, tonight || 1));
  const pct = Math.round((done / days) * 100);

  // آخر مقطع في ورد الليلة خلص: الجزء بيتعلّم لوحده (لما كارت الورد الكامل مفتوح، هو اللي بيعمل ده)
  const portionIndex = w.portion?.index;
  const markDone = w.markDone;
  useEffect(() => {
    if (open || !isRamadan) return;
    const onEnd = (e: Event) => {
      if ((e as CustomEvent<string>).detail === `wird-${portionIndex}-end`) markDone();
    };
    window.addEventListener("yd-clip-ended", onEnd);
    return () => window.removeEventListener("yd-clip-ended", onEnd);
  }, [open, isRamadan, portionIndex, markDone]);

  const listen = async () => {
    if (!w.portion) return;
    let chosen: string | null = null;
    try {
      chosen = localStorage.getItem(EDITION_KEY);
    } catch {
      /* تجاهل */
    }
    const editions = new Set(items.map(editionOf));
    const ed = chosen && editions.has(chosen) ? chosen : editions.has(MURATTAL) ? MURATTAL : [...editions][0];
    const bySurah = new Map<number, Recording>();
    const ordered = [...items].sort((a, b) => Number(editionOf(b) === ed) - Number(editionOf(a) === ed) || Number(!!a.youtubeId) - Number(!!b.youtubeId));
    for (const r of ordered) if (r.surah && !bySurah.has(r.surah)) bySurah.set(r.surah, r);
    setLoading(true);
    try {
      const q = await buildQueue(w.portion, bySurah);
      if (q.length) p.playQueue(q, 0);
    } finally {
      setLoading(false);
    }
  };

  const start = async () => {
    if (w.plan && !(await ask(t("عندك خطة ورد شغالة. تبدأ ختمة رمضان بدلها؟"), { confirm: t("ابدأ ختمة رمضان") }))) return;
    w.startRamadan(pick);
  };

  const primary = !w.ready ? null : !isRamadan ? (
    <button type="button" onClick={start} className={btnPrimary}>
      {t("ابدأ {x}", { x: t(khatmaName(pick, true)) })}
    </button>
  ) : w.finished ? (
    <span className={`${btnPrimary} pointer-events-none`}>{t("ختمت القرآن، تقبّل الله منك")}</span>
  ) : changing ? (
    <button type="button" onClick={() => w.startRamadan(pick)} className={btnPrimary}>
      {t("غيّر لـ{x}", { x: t(khatmaName(pick, true)) })}
    </button>
  ) : notStarted ? (
    <span className={`${btnPrimary} pointer-events-none opacity-70`}>{t("الختمة بتبدأ أول ليلة في رمضان")}</span>
  ) : (
    <button type="button" onClick={listen} disabled={loading || !w.portion} className={btnPrimary}>
      <PlayIcon className="h-4 w-4" />
      {loading
        ? t("جارٍ التحضير…")
        : days === 30
          ? t("اسمع ورد الليلة: الجزء {n}", { n: toArabicDigits(juzTonight) })
          : t("اسمع ورد الليلة {n} من {d}", { n: toArabicDigits(juzTonight), d: toArabicDigits(days) })}
    </button>
  );

  // أنواع الختمة: قبل ما يبدأ، ولو اختار ورمضان لسه مجاش (يقدر يغيّر). بعد أول ليلة بتستخبى
  const typePicker = (
    <div role="radiogroup" aria-label={t("نوع الختمة")} className="mt-4 grid max-w-[560px] grid-cols-2 gap-2 lg:grid-cols-4">
      {RAMADAN_KHATMA_TYPES.map((k) => {
        const on = pick === k.days;
        return (
          <button
            key={k.days}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setPick(k.days)}
            className={`flex flex-col items-start gap-0.5 rounded-2xl border px-3 py-2.5 text-start transition-colors ${
              on ? "border-gold-soft bg-gold-soft/15" : "border-gold-soft/20 bg-[#0F241D]/40 hover:border-gold-soft/45"
            }`}
          >
            <b className={`text-[15px] leading-6 ${on ? "text-gold-soft" : "text-[#F4EEE1]"}`}>{t(k.name)}</b>
            <span className="text-xs leading-5 text-[#C9D3CC]">
              {t("{n} يوم", { n: toArabicDigits(k.days) })} · {dailyAmountLabel(k.days)}
            </span>
            <span className={`text-[11px] leading-5 text-[#C9D3CC]/75 ${k.from.startsWith("﴿") ? "font-quran text-[13px]" : ""}`}>
              {t(k.days === 30 ? "جزء كل ليلة، وتختم مع آخر ليلة" : k.from)}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <section
        id="khatma"
        aria-labelledby="ramadan-khatma-title"
        className="relative isolate scroll-mt-24 overflow-hidden rounded-[28px] border border-gold-soft/30 bg-[linear-gradient(160deg,#1E4A3C_0%,#143A2E_45%,#0F241D_100%)] px-5 py-6 shadow-[0_24px_60px_-36px_rgb(205_170_98/0.45)] lg:grid lg:grid-cols-[minmax(0,1fr)_440px] lg:items-center lg:gap-10 lg:rounded-[36px] lg:bg-[linear-gradient(115deg,#1E4A3C_0%,#143A2E_45%,#0F241D_100%)] lg:px-12 lg:py-11"
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <span className="pattern-stars absolute inset-0 opacity-[0.08]" />
          <span className="absolute -left-16 -top-20 h-64 w-64 rounded-full bg-gold-soft/[0.16] blur-[50px] lg:-left-20 lg:-top-32 lg:h-[420px] lg:w-[420px] lg:blur-[70px]" />
        </div>

        <div className="flex flex-col">
          <span className="flex items-center gap-2 self-start rounded-full bg-gold-soft/[0.14] px-3 py-1.5 caption-3 text-gold-soft">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold-soft shadow-[0_0_0_3px_rgb(231_205_148/0.2)]" />
            {isRamadan ? `${t(khatmaName(planDays!, true))} · ${dailyAmountLabel(planDays!)}` : t("ختمة رمضان")}
          </span>

          {/* المشهد على الموبايل: فوق الكلام */}
          <KhatmaScene pct={pct} juz={juzTonight} className="mx-auto mt-3 h-[270px] w-[300px] lg:hidden" />

          <h2 id="ramadan-khatma-title" className="mt-4 font-ruqaa text-4xl font-bold leading-[1.25] text-[#F4EEE1] lg:text-[56px] lg:leading-[1.2]">
            {isRamadan ? t(khatmaName(planDays!, true)) : t("اختم القرآن بصوت الشيخ")}
          </h2>
          {isRamadan ? (
            <>
              <p className="mt-1.5 max-w-[560px] text-sm leading-[22px] text-[#C9D3CC] lg:mt-2 lg:text-[17px] lg:leading-7">
                {t("{x} في الليلة، والموقع بيفتكر وقفت فين.", { x: dailyAmountLabel(planDays!) })}
              </p>
              {notStarted && (
                <>
                  <p className="mt-3 text-xs leading-5 text-gold-soft/85">{t("تقدر تغيّر نوع الختمة لحد أول ليلة في رمضان.")}</p>
                  {typePicker}
                </>
              )}
            </>
          ) : (
            <>
              {/* الدعوة للختمة: بالآية الأول، وبعدين «نبدأ مع بعض» */}
              <p dir="rtl" lang="ar" className="mt-2 font-quran text-xl leading-9 text-gold-soft lg:text-2xl">
                ﴿شَهْرُ رَمَضَانَ الَّذِي أُنزِلَ فِيهِ الْقُرْآنُ﴾
              </p>
              <p className="mt-1 max-w-[560px] text-sm leading-[22px] text-[#C9D3CC] lg:text-[17px] lg:leading-7">
                {t("شهر القرآن، وخير ما يُستقبل به ختمة لكتاب الله. نبدأ مع بعض ختمة بصوت الشيخ، واختار المدة اللي تقدر تكمّل عليها.")}
              </p>
              {typePicker}
            </>
          )}

          {/* ٣٠ جزء = ٣٠ نجمة، والعدّاد تحتها بنفس عرضها بالظبط */}
          <div className="mt-5 flex w-full max-w-[560px] flex-col lg:mt-7 lg:w-fit">
          <ol
            aria-label={t("أجزاء الختمة")}
            className="grid gap-x-[5px] gap-y-1.5 lg:gap-x-1.5 lg:gap-y-2"
            // نجمة لكل ليلة في الختمة: ١٠ في الصف (أو كلهم لو أقل)، و١٥ على الشاشة الكبيرة
            style={{ gridTemplateColumns: `repeat(${Math.min(10, days)}, minmax(0, 28px))` }}
          >
            {Array.from({ length: days }, (_, i) => {
              const state = i < done ? "done" : i === currentIdx ? "now" : "left";
              return (
                <li key={i} title={days === 30 ? t("الجزء {n}", { n: toArabicDigits(i + 1) }) : t("الليلة {n}", { n: toArabicDigits(i + 1) })}>
                  <svg viewBox="0 0 24 24" aria-hidden className={`block h-auto w-full ${state === "left" ? "text-fg/20" : "text-gold-soft"} ${state === "now" ? "drop-shadow-[0_0_6px_rgb(231_205_148/0.6)]" : ""}`}>
                    <path d={STAR24} fill="currentColor" fillOpacity={state === "done" ? 1 : state === "now" ? 0.18 : 0} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                  </svg>
                  <span className="sr-only">{t(state === "done" ? "خلص" : state === "now" ? "الليلة" : "لسه")}</span>
                </li>
              );
            })}
          </ol>
          <div className="mt-2 flex justify-between caption-4 text-muted lg:mt-2.5">
            <span>
              <b className="font-semibold text-gold-soft">
                {days === 30 ? t("{n} جزء", { n: toArabicDigits(done) }) : t("{n} ليلة", { n: toArabicDigits(done) })}
              </b>{" "}
              {t("خلّصتها")}
            </span>
            <span>{days === 30 ? t("فاضل {n} جزء", { n: toArabicDigits(30 - done) }) : t("فاضل {n} ليلة", { n: toArabicDigits(days - done) })}</span>
          </div>
          </div>

          <div className="mt-5 flex flex-col gap-2.5 lg:mt-7 lg:flex-row lg:flex-wrap lg:gap-3">
            {primary}
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              className="flex h-12 items-center justify-center rounded-full border border-gold-soft/35 px-5 button-sm text-text transition-colors duration-300 ease-out hover:bg-gold-soft/10 lg:h-[52px] lg:text-base"
            >
              {t("خطة الختمة والتذكير")}
            </button>
          </div>
        </div>

        {/* المشهد على الديسكتوب: على الشمال */}
        <KhatmaScene pct={pct} juz={juzTonight} className="hidden h-[400px] w-[440px] justify-self-center lg:block" big />
      </section>

      {/* خطة الختمة في نافذة: التذكير، والنسخة، والحفظ، وإيقاف الخطة */}
      {open && <PlanDialog items={items} onClose={() => setOpen(false)} />}
    </div>
  );
}

const btnPrimary =
  "flex h-12 items-center justify-center gap-2 rounded-full bg-accent px-5 button-sm text-accent-ink shadow-[0_10px_30px_-10px_rgb(205_170_98/0.7)] transition-colors duration-300 ease-out hover:bg-accent-hover active:scale-[0.98] disabled:opacity-60 lg:h-[52px] lg:text-base";

/** مصحف مفتوح على رحلة، والنجمة الكبيرة (تقدّم الختمة) منوّرة فوقه. كله زينة إلا رقم الجزء. */
function KhatmaScene({ pct, juz, className = "", big = false }: { pct: number; juz: number; className?: string; big?: boolean }) {
  const { t, toArabicDigits } = useL();
  const star = big ? 220 : 160;
  const g = big ? "kd" : "km"; // ids مختلفة للنسختين عشان التدرجات ما تتلخبطش
  return (
    <div className={`relative ${className}`}>
      {big && (
        <svg aria-hidden width="440" height="400" className="absolute inset-0">
          <g fill="#F3E2B8">
            {[[40, 60, 1.6, 0.7], [400, 40, 1.4, 0.6], [380, 150, 2, 0.5], [70, 170, 1.2, 0.6], [20, 250, 1.6, 0.4], [425, 250, 1.4, 0.5], [110, 30, 1.2, 0.5], [330, 20, 1.6, 0.6]].map(([cx, cy, r, o], i) => (
              <circle key={i} cx={cx} cy={cy} r={r} opacity={o} />
            ))}
          </g>
        </svg>
      )}
      {/* نور نازل من النجمة على المصحف */}
      <span aria-hidden className="absolute left-1/2 top-[37%] h-[55%] w-[70%] -translate-x-1/2 bg-[radial-gradient(50%_60%_at_50%_30%,rgb(231_205_148/0.22),transparent_75%)] blur-md" />

      <svg aria-hidden viewBox="0 0 440 200" className="absolute bottom-0 left-0 h-auto w-full">
        <defs>
          <linearGradient id={`${g}pgL`} x1="1" x2="0"><stop offset="0" stopColor="#D9CDAF" /><stop offset=".25" stopColor="#F1E8D2" /><stop offset="1" stopColor="#E9DFC4" /></linearGradient>
          <linearGradient id={`${g}pgR`} x1="0" x2="1"><stop offset="0" stopColor="#D9CDAF" /><stop offset=".25" stopColor="#F1E8D2" /><stop offset="1" stopColor="#E9DFC4" /></linearGradient>
          <linearGradient id={`${g}wood`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#7A4A26" /><stop offset="1" stopColor="#3E2414" /></linearGradient>
        </defs>
        <ellipse cx="220" cy="188" rx="170" ry="10" fill="rgb(0 0 0 / 0.35)" />
        <path d="M110 186 L300 92 L318 104 L130 196 Z" fill={`url(#${g}wood)`} />
        <path d="M330 186 L140 92 L122 104 L310 196 Z" fill={`url(#${g}wood)`} />
        <path d="M220 112 C170 92 110 88 48 98 L40 32 C104 20 168 24 220 46 C272 24 336 20 400 32 L392 98 C330 88 270 92 220 112 Z" fill="#1E4A3C" stroke="#CDAA62" strokeWidth="1.2" />
        <path d="M220 104 C172 86 116 82 58 90 L52 36 C110 26 170 30 220 50 Z" fill={`url(#${g}pgL)`} />
        <path d="M220 104 C268 86 324 82 382 90 L388 36 C330 26 270 30 220 50 Z" fill={`url(#${g}pgR)`} />
        <path d="M210 94 C170 80 124 77 74 83 L69 44 C118 36 168 40 210 56 Z" fill="none" stroke="#B8924A" strokeWidth="1.2" />
        <path d="M230 94 C270 80 316 77 366 83 L371 44 C322 36 272 40 230 56 Z" fill="none" stroke="#B8924A" strokeWidth="1.2" />
        <path d="M196 58 C176 51 150 48 124 49 L123 59 C148 58 174 61 194 67 Z" fill="#1E4A3C" stroke="#B8924A" strokeWidth=".8" />
        <path d="M244 58 C264 51 290 48 316 49 L317 59 C292 58 266 61 246 67 Z" fill="#1E4A3C" stroke="#B8924A" strokeWidth=".8" />
        <g stroke="#7A6A48" strokeWidth="1.6" strokeLinecap="round" opacity=".55" fill="none">
          <path d="M200 74 C168 64 128 61 88 64" />
          <path d="M202 82 C170 72 128 69 86 72" />
          <path d="M204 90 C176 80 136 77 92 79" />
          <path d="M240 74 C272 64 312 61 352 64" />
          <path d="M238 82 C270 72 312 69 354 72" />
          <path d="M236 90 C264 80 304 77 348 79" />
        </g>
        <path d="M220 50 L220 106" stroke="#B8924A" strokeWidth="1.4" />
        <path d="M226 104 l0 40 l6 -6 l6 6 l0 -42" fill="#CDAA62" />
      </svg>

      {/* النجمة: إطارها بيتملى بنسبة الختمة */}
      <div className="absolute left-1/2 top-0 -translate-x-1/2" style={{ width: star, height: star }}>
        <svg viewBox="0 0 200 200" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <radialGradient id={`${g}core`} cx="50%" cy="45%" r="60%">
              <stop offset="0" stopColor="#17392E" />
              <stop offset="1" stopColor="#0E231C" />
            </radialGradient>
          </defs>
          <path d="M100 8l27 27h38v38l27 27-27 27v38h-38l-27 27-27-27H35v-38L8 100l27-27V35h38z" fill="rgb(231 205 148 / 0.06)" />
          <path d={STAR200} fill={`url(#${g}core)`} stroke="rgb(241 238 230 / 0.12)" strokeWidth="6" strokeLinejoin="round" />
          <path d={STAR200} pathLength={100} fill="none" stroke="#E7CD94" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={`${pct} 100`} className="drop-shadow-[0_0_5px_rgb(231_205_148/0.35)]" />
          {big && (
            <g fill="none" stroke="rgb(231 205 148 / 0.22)" strokeWidth="1">
              <rect x="62" y="62" width="76" height="76" />
              <rect x="62" y="62" width="76" height="76" transform="rotate(45 100 100)" />
            </g>
          )}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className={`text-muted ${big ? "caption-4" : "text-[11px] leading-[14px]"}`}>{t("الليلة")}</div>
            <div className={`font-ruqaa font-bold leading-[1.05] text-gold-soft ${big ? "text-[58px]" : "text-[44px]"}`}>{toArabicDigits(juz)}</div>
            <div className={big ? "caption-2 text-text" : "text-[11px] leading-[14px] text-text"}>{t("الجزء {n}", { n: toArabicDigits(juz) })}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** نافذة خطة الختمة: من تحت على الموبايل، وفي النص على الديسكتوب */
function PlanDialog({ items, onClose }: { items: Recording[]; onClose: () => void }) {
  const { t } = useL();
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6">
      <div aria-hidden onClick={onClose} className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t("خطة الختمة والتذكير")}
        aria-describedby={titleId}
        tabIndex={-1}
        className="relative max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] border border-gold-soft/25 bg-[linear-gradient(160deg,#1A3F33_0%,#10261F_100%)] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5 text-text shadow-float outline-none sm:max-w-[640px] sm:rounded-[32px] sm:p-8"
      >
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-fg/15 sm:hidden" />
        <button
          type="button"
          onClick={onClose}
          aria-label={t("إغلاق")}
          className="absolute end-4 top-4 hidden h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-fg/5 hover:text-text sm:flex"
        >
          ✕
        </button>
        <span id={titleId} className="sr-only">{t("خطة الختمة والتذكير")}</span>
        <WirdCard items={items} bare />
      </div>
    </div>
  );
}
