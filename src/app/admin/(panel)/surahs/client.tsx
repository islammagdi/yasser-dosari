"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { surahName } from "@/lib/quran";
import { DUA_TITLE } from "@/lib/surahIndex";
import { toArabicDigits } from "@/lib/format";
import { saveDetectedSurahs } from "../../actions";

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

const CONF: Record<Conf, { label: string; cls: string }> = {
  high: { label: "أكيدة", cls: "bg-accent/15 text-accent" },
  medium: { label: "غالبًا", cls: "bg-gold/15 text-gold-soft" },
  low: { label: "مش أكيدة", cls: "bg-[#E5636B]/15 text-[#E5636B]" },
};

const btn = "min-h-11 rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-50";

export function SurahDetect({ todo }: { todo: TodoItem[] }) {
  const [results, setResults] = useState<Result[] | null>(null);
  const [fileError, setFileError] = useState("");
  /** السور المختارة لكل تلاوة: id → أرقام السور */
  const [picked, setPicked] = useState<Record<string, number[]>>({});
  const [filter, setFilter] = useState<"all" | "review" | "nothing" | "dua">("all");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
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
      setResults(rows);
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
  const toSave = Object.entries(picked).filter(([, s]) => s.length);

  const save = () =>
    start(async () => {
      setMsg("");
      let ok = 0;
      // على دفعات عشان الطلب ميبقاش كبير
      for (let i = 0; i < toSave.length; i += 200) {
        const res = await saveDetectedSurahs(toSave.slice(i, i + 200).map(([id, surahs]) => ({ id, surahs })));
        if (!res.ok) {
          setMsg(res.message);
          return;
        }
        ok += Math.min(200, toSave.length - i);
      }
      const saved = new Set(toSave.map(([id]) => id));
      setResults((r) => (r ? r.filter((x) => !saved.has(x.id)) : r));
      setPicked({});
      setMsg(`✓ اتربط ${toArabicDigits(ok)} تلاوة بالسور.`);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-6">
      <Step n={1} title="نزّل قايمة التلاوات">
        <p className="text-sm leading-7 text-muted">ملف فيه التلاوات اللي مش مربوطة وروابط الصوت بتاعتها. حطه في فولدر السكريبت.</p>
        <button type="button" onClick={downloadTodo} disabled={!todo.length} className={`${btn} self-start bg-accent text-accent-ink`}>
          تنزيل surah-todo.json ({toArabicDigits(todo.length)})
        </button>
      </Step>

      <Step n={2} title="شغّل السكريبت على جهازك">
        <ol className="list-decimal space-y-1 ps-5 text-sm leading-7 text-muted">
          <li>
            حط <code dir="ltr">surah-todo.json</code> في فولدر <code dir="ltr">surah-tool</code> جنب <code dir="ltr">run-surahs.bat</code>.
          </li>
          <li>
            جرّب على ٥ تلاوات الأول: افتح cmd في الفولدر واكتب <code dir="ltr">run-surahs.bat --limit 5</code>، وارفع النتيجة هنا وشوفها.
          </li>
          <li>
            لو النتايج كويسة، شغّل <code dir="ltr">run-surahs.bat</code> من غير حاجة وسيبه يكمّل. لو وقفته، شغّله تاني وهيكمّل من مكانه.
          </li>
        </ol>
      </Step>

      <Step n={3} title="ارفع النتايج وراجعها">
        <label className="flex flex-col gap-2 text-sm">
          <span className="text-muted">
            ملف <code dir="ltr">surah-results.json</code> من فولدر السكريبت
          </span>
          <input type="file" accept="application/json,.json" onChange={(e) => loadResults(e.target.files?.[0])} className="text-sm" />
        </label>
        {fileError && <p className="text-sm text-[#E5636B]">{fileError}</p>}
      </Step>

      {results && (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Tab on={filter === "all"} onClick={() => setFilter("all")}>
              الكل ({toArabicDigits(results.length)})
            </Tab>
            <Tab on={filter === "review"} onClick={() => setFilter("review")}>
              محتاجة مراجعة ({toArabicDigits(stats.review)})
            </Tab>
            <Tab on={filter === "nothing"} onClick={() => setFilter("nothing")}>
              ما اتعرفش عليها ({toArabicDigits(stats.nothing)})
            </Tab>
            {stats.dua > 0 && (
              <Tab on={filter === "dua"} onClick={() => setFilter("dua")}>
                أدعية ({toArabicDigits(stats.dua)})
              </Tab>
            )}
            <span className="text-muted">أكيدة كلها: {toArabicDigits(stats.sure)}</span>
          </div>

          <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-raised">
            {shown.map((r) => {
              const t = byId.get(r.id)!;
              const sel = picked[r.id] ?? [];
              return (
                <li key={r.id} className="flex flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a href={t.href} target="_blank" rel="noreferrer" className="font-semibold hover:text-gold-soft hover:underline">
                      {t.title}
                    </a>
                    <audio controls preload="none" src={t.url} className="h-9 max-w-full" />
                  </div>
                  {r.dua && r.surahs?.length > 0 && (
                    <p className="text-sm text-gold-soft">ده تسجيل دعاء: الآيات دي غالبًا اقتباسات في الدعاء، فمش متختارة. اختار سورة بس لو فعلًا اتقرت في التسجيل.</p>
                  )}
                  {r.surahs?.length ? (
                    <div className="flex flex-wrap gap-2">
                      {r.surahs.map((s) => {
                        const on = sel.includes(s.surah);
                        return (
                          <button
                            key={s.surah}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggle(r.id, s.surah)}
                            className={`flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm ${on ? "border-accent bg-accent/10" : "border-line-strong opacity-70"}`}
                          >
                            <span aria-hidden>{on ? "☑" : "☐"}</span>
                            <span className="font-semibold">سورة {surahName(s.surah)}</span>
                            <span className="text-muted">
                              آيات {toArabicDigits(s.from)}–{toArabicDigits(s.to)} تقريبًا
                            </span>
                            <span className={`rounded-full px-2 py-0.5 text-xs ${CONF[s.conf].cls}`}>{s.quote && !r.dua ? "اقتباس غالبًا" : CONF[s.conf].label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-muted">
                      {r.status === "error" ? `حصل خطأ: ${r.error ?? ""}` : "ما اتعرفش على سورة (غالبًا التسجيل مفيهوش غير الفاتحة، أو الصوت مش واضح)."}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="sticky bottom-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-soft">
            <button type="button" onClick={save} disabled={pending || !toSave.length} className={`${btn} bg-accent text-accent-ink`}>
              {pending ? "بيتحفظ…" : `احفظ المختار (${toArabicDigits(toSave.length)} تلاوة)`}
            </button>
            <span className="text-sm text-muted">السور اللي «مش أكيدة» أو «اقتباس غالبًا» أو جوه تسجيلات الأدعية مش متختارة. اسمع التلاوة واختارها بإيدك لو صح.</span>
          </div>
        </section>
      )}
      {msg && <p className="text-sm text-gold-soft">{msg}</p>}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line p-5">
      <h2 className="flex items-center gap-3 font-display text-xl font-bold">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold/15 text-base text-gold-soft">{toArabicDigits(n)}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Tab({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={`min-h-10 rounded-full px-4 font-semibold ${on ? "bg-accent text-accent-ink" : "border border-line-strong text-muted hover:text-text"}`}>
      {children}
    </button>
  );
}
