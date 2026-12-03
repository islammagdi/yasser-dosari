"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { surahName } from "@/lib/quran";
import { DUA_TITLE } from "@/lib/surahIndex";
import { toArabicDigits } from "@/lib/format";
import { SURAH_NAMES } from "@/lib/quran";
import { saveDetectedSurahs } from "../../actions";
import { btnPri, btnSec, card, chip, Tag, type Tone } from "../../ui";

export type TodoItem = { id: string; title: string; href: string; url: string; duration: number };

type Conf = "high" | "medium" | "low";
type Found = { surah: number; from: number; to: number; hits: number; windows: number; conf: Conf; quote?: boolean };
type Result = { id: string; title?: string; surahs: Found[]; status: "ok" | "nothing" | "error"; error?: string; dua?: boolean };

/**
 * الدعاء فيه آيات كتير («ربنا آتنا في الدنيا حسنة»، «ربنا لا تزغ قلوبنا»…) فالسكريبت بيلاقيها في المصحف.
 * الفرق إن السورة اللي بتتقري بتمشي آيات ورا بعض، والاقتباس آية أو اتنين في جزء واحد بس من التسجيل.
 */
function review(r: Result, title: string): Result {
  const dua = DUA_TITLE.test(title);
  return {
    ...r,
    dua,
    surahs: (r.surahs ?? []).map((s) => {
      const quote = s.to - s.from < 2 && s.windows <= 1;
      return { ...s, quote, conf: dua || quote ? "low" : s.conf };
    }),
  };
}

const CONF: Record<Conf, { label: string; tone: Tone }> = {
  high: { label: "أكيدة", tone: "green" },
  medium: { label: "غالبًا", tone: "gold" },
  low: { label: "مش أكيدة", tone: "orange" },
};

export function SurahDetect({ todo }: { todo: TodoItem[] }) {
  const [results, setResults] = useState<Result[] | null>(null);
  const [fileError, setFileError] = useState("");
  /** السور المختارة لكل تلاوة: id → أرقام السور */
  const [picked, setPicked] = useState<Record<string, number[]>>({});
  const [filter, setFilter] = useState<"all" | "review" | "nothing" | "dua">("all");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [, start] = useTransition();
  const router = useRouter();
  const byId = useMemo(() => new Map(todo.map((t) => [t.id, t])), [todo]);

  const downloadTodo = () => {
    const blob = new Blob([JSON.stringify({ version: 1, generated: new Date().toISOString(), items: todo }, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "surah-todo.json";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  const loadResults = async (file: File | undefined) => {
    setFileError("");
    setMsg("");
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const list: Result[] = Array.isArray(data?.items) ? data.items : [];
      // اللي اتربط خلاص من رفعة قبل كده مش في القايمة تاني
      const rows = list.filter((r) => r && typeof r.id === "string" && byId.has(r.id)).map((r) => review(r, byId.get(r.id)!.title));
      if (!rows.length) throw new Error("الملف مفيهوش نتايج لتلاوات لسه مش مربوطة");
      // الأكيدة الأول
      const rank = (r: Result) => (!r.surahs?.length ? 3 : r.surahs.every((s) => s.conf === "high") ? 0 : r.surahs.some((s) => s.conf !== "low") ? 1 : 2);
      setResults(rows.sort((a, b) => rank(a) - rank(b)));
      // الاختيار الأولي: السور الأكيدة والغالبًا، والمش أكيدة تختارها بإيدك
      setPicked(Object.fromEntries(rows.map((r) => [r.id, (r.surahs ?? []).filter((s) => s.conf !== "low").map((s) => s.surah)])));
    } catch (e) {
      setResults(null);
      setFileError(e instanceof Error ? e.message : "الملف ده مش ملف نتايج");
    }
  };

  const toggle = (id: string, surah: number) =>
    setPicked((p) => {
      const cur = p[id] ?? [];
      return { ...p, [id]: cur.includes(surah) ? cur.filter((x) => x !== surah) : [...cur, surah] };
    });

  const play = (t: TodoItem) => {
    const a = audio.current;
    if (!a) return;
    if (playing === t.id) {
      a.pause();
      return setPlaying(null);
    }
    a.src = t.url;
    a.play().catch(() => setPlaying(null));
    setPlaying(t.id);
  };

  const stats = useMemo(() => {
    const r = results ?? [];
    return {
      sure: r.filter((x) => x.surahs?.length && x.surahs.every((s) => s.conf === "high")).length,
      review: r.filter((x) => x.surahs?.some((s) => s.conf !== "high")).length,
      nothing: r.filter((x) => !x.surahs?.length).length,
      dua: r.filter((x) => x.dua).length,
    };
  }, [results]);

  const shown = (results ?? []).filter((r) =>
    filter === "nothing" ? !r.surahs?.length : filter === "dua" ? r.dua : filter === "review" ? r.surahs?.some((s) => s.conf !== "high") : true,
  );
  const sureIds = (results ?? []).filter((r) => r.surahs?.length && r.surahs.every((s) => s.conf === "high") && (picked[r.id] ?? []).length).map((r) => r.id);
  const toSave = Object.entries(picked).filter(([, s]) => s.length);

  /** بيحفظ التلاوات دي ويشيلها من القايمة */
  const save = (ids: string[], key: string) =>
    start(async () => {
      setMsg("");
      setBusy(key);
      const rows = ids.map((id) => ({ id, surahs: picked[id] ?? [] })).filter((r) => r.surahs.length);
      // على دفعات عشان الطلب ميبقاش كبير
      for (let i = 0; i < rows.length; i += 200) {
        const res = await saveDetectedSurahs(rows.slice(i, i + 200));
        if (!res.ok) {
          setMsg(res.message);
          setBusy(null);
          return;
        }
      }
      const saved = new Set(rows.map((r) => r.id));
      setResults((r) => (r ? r.filter((x) => !saved.has(x.id)) : r));
      setPicked((p) => Object.fromEntries(Object.entries(p).filter(([id]) => !saved.has(id))));
      setMsg(`✓ اتربط ${toArabicDigits(rows.length)} تلاوة بالسور.`);
      setBusy(null);
      router.refresh();
    });
  const skip = (id: string) => setResults((r) => (r ? r.filter((x) => x.id !== id) : r));

  return (
    <div className="flex flex-col gap-5">
      <audio ref={audio} onEnded={() => setPlaying(null)} preload="none" className="hidden" />
      <details className={`${card} p-5`} open={!results}>
        <summary className="cursor-pointer text-[15px] font-semibold text-gold-soft">إزاي أشغّل السكريبت؟</summary>
        <ol className="mt-4 grid gap-4 md:grid-cols-3">
          <Step n={1} title="نزّل قايمة التلاوات">
            <p>ملف فيه التلاوات اللي مش مربوطة وروابط الصوت بتاعتها. حطه في فولدر السكريبت.</p>
            <button type="button" onClick={downloadTodo} disabled={!todo.length} className={`${btnPri} self-start`}>
              تنزيل surah-todo.json ({toArabicDigits(todo.length)})
            </button>
          </Step>
          <Step n={2} title="شغّل السكريبت على جهازك">
            <p>
              حط الملف في فولدر <code dir="ltr">surah-tool</code>، وافتح cmd فيه. جرّب الأول على ٥: <code dir="ltr">run-surahs.bat --limit 5</code>، ولو كويسة شغّل{" "}
              <code dir="ltr">run-surahs.bat</code> وسيبه يكمّل. لو وقفته بيكمّل من مكانه.
            </p>
          </Step>
          <Step n={3} title="ارفع النتايج">
            <p>
              ملف <code dir="ltr">surah-results.json</code> من فولدر السكريبت.
            </p>
            <label className={`${btnSec} cursor-pointer self-start`}>
              اختار ملف النتايج
              <input type="file" accept="application/json,.json" onChange={(e) => loadResults(e.target.files?.[0])} className="sr-only" />
            </label>
            {fileError && <p className="text-[#F0A49E]">{fileError}</p>}
          </Step>
        </ol>
      </details>

      {results && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setFilter("all")} className={chip(filter === "all")}>
                مستنية مراجعتك {toArabicDigits(results.length)}
              </button>
              <button type="button" onClick={() => setFilter("review")} className={chip(filter === "review")}>
                محتاجة تسمعها {toArabicDigits(stats.review)}
              </button>
              <button type="button" onClick={() => setFilter("nothing")} className={chip(filter === "nothing")}>
                ما اتعرفش عليها {toArabicDigits(stats.nothing)}
              </button>
              {stats.dua > 0 && (
                <button type="button" onClick={() => setFilter("dua")} className={chip(filter === "dua")}>
                  أدعية {toArabicDigits(stats.dua)}
                </button>
              )}
            </div>
            <button type="button" onClick={() => save(sureIds, "sure")} disabled={!!busy || !sureIds.length} className={btnPri}>
              {busy === "sure" ? "بيتحفظ…" : `اعتمد الأكيدة كلها (${toArabicDigits(sureIds.length)})`}
            </button>
          </div>

          <ul className="flex flex-col gap-2.5">
            {shown.map((r) => {
              const t = byId.get(r.id)!;
              const sel = picked[r.id] ?? [];
              const extra = sel.filter((n) => !r.surahs?.some((s) => s.surah === n));
              return (
                <li key={r.id} className={`${card} grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] lg:items-center`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => play(t)}
                      aria-label={playing === t.id ? "إيقاف" : `استماع: ${t.title}`}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm ${playing === t.id ? "bg-accent text-accent-ink" : "border border-line-strong hover:border-gold/60"}`}
                    >
                      {playing === t.id ? "❚❚" : "▶"}
                    </button>
                    <span className="flex min-w-0 flex-col">
                      <a href={t.href} target="_blank" rel="noreferrer" className="truncate font-semibold hover:text-gold-soft">
                        {t.title}
                      </a>
                      <span className="text-xs text-muted">{t.duration ? `${toArabicDigits(Math.round(t.duration / 60))} دقيقة` : ""}</span>
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(r.surahs ?? []).map((s) => {
                        const on = sel.includes(s.surah);
                        return (
                          <button
                            key={s.surah}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggle(r.id, s.surah)}
                            title={`آيات ${s.from}–${s.to} تقريبًا`}
                            className={`flex min-h-9 items-center gap-2 rounded-full border px-3 text-[13px] ${on ? "border-gold/60 bg-gold/[.12] text-gold-soft" : "border-line-strong text-muted opacity-70"}`}
                          >
                            <b className={`font-semibold ${on ? "" : "line-through"}`}>{surahName(s.surah)}</b>
                            <span className="text-[11px] opacity-80">
                              {toArabicDigits(s.from)}–{toArabicDigits(s.to)}
                            </span>
                            <Tag tone={CONF[s.conf].tone}>{s.quote && !r.dua ? "اقتباس غالبًا" : CONF[s.conf].label}</Tag>
                          </button>
                        );
                      })}
                      {extra.map((n) => (
                        <button key={n} type="button" onClick={() => toggle(r.id, n)} className="flex min-h-9 items-center gap-1.5 rounded-full border border-gold/60 bg-gold/[.12] px-3 text-[13px] font-semibold text-gold-soft">
                          {surahName(n)} <span aria-hidden>×</span>
                        </button>
                      ))}
                      <select
                        value=""
                        onChange={(e) => Number(e.target.value) && !sel.includes(Number(e.target.value)) && toggle(r.id, Number(e.target.value))}
                        aria-label={`إضافة سورة لـ ${t.title}`}
                        className="min-h-9 w-28 rounded-full border border-dashed border-line-strong bg-transparent px-3 text-[13px] text-muted hover:text-text"
                      >
                        <option value="">+ سورة</option>
                        {SURAH_NAMES.map((name, i) => (
                          <option key={i} value={i + 1}>
                            {i + 1}. {name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {r.dua && r.surahs?.length > 0 && <p className="text-xs text-gold-soft">تسجيل دعاء: الآيات دي غالبًا اقتباسات، فمش متختارة.</p>}
                    {!r.surahs?.length && (
                      <p className="text-xs text-muted">{r.status === "error" ? `حصل خطأ: ${r.error ?? ""}` : "ما اتعرفش على سورة (غالبًا الفاتحة بس، أو الصوت مش واضح). اسمعها وضيف السورة بإيدك."}</p>
                    )}
                  </div>
                  <div className="flex gap-1.5 lg:justify-end">
                    <button type="button" onClick={() => skip(r.id)} className="min-h-9 rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60">
                      تخطّي
                    </button>
                    <button
                      type="button"
                      onClick={() => save([r.id], r.id)}
                      disabled={!!busy || !sel.length}
                      className="min-h-9 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-40"
                    >
                      {busy === r.id ? "…" : "اعتمد"}
                    </button>
                  </div>
                </li>
              );
            })}
            {shown.length === 0 && <li className={`${card} p-6 text-center text-sm text-muted`}>مفيش حاجة هنا ✓</li>}
          </ul>

          {toSave.length > 0 && (
            <div className="sticky bottom-4 flex flex-wrap items-center gap-3 rounded-2xl border border-gold/40 bg-[#18251F]/95 p-3 shadow-float backdrop-blur">
              <button type="button" onClick={() => save(toSave.map(([id]) => id), "all")} disabled={!!busy} className={btnPri}>
                {busy === "all" ? "بيتحفظ…" : `احفظ كل المختار (${toArabicDigits(toSave.length)} تلاوة)`}
              </button>
              <span className="text-[13px] text-muted">السور المشطوبة مش هتتحفظ. «مش أكيدة» و«اقتباس» مش متختارة من الأول: اسمع واختارها لو صح.</span>
            </div>
          )}
        </section>
      )}
      {msg && <p className="text-sm text-gold-soft">{msg}</p>}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2.5 rounded-2xl bg-ink/60 p-4 text-[13px] leading-6 text-muted">
      <b className="flex items-center gap-2.5 text-[15px] text-text">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold/[.16] text-sm text-gold-soft">{toArabicDigits(n)}</span>
        {title}
      </b>
      {children}
    </li>
  );
}
