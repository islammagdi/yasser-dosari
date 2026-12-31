"use client";

import { useEffect, useMemo, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { ask } from "@/lib/confirm";
import { clearListened, clearSeenClips, useHistory, type HistoryEntry } from "@/lib/useHistory";
import { useInProgress } from "@/lib/useProgress";
import type { ClipCard } from "./ClipOfDay";
import { EmptyState } from "./EmptyState";
import { RecordingRow } from "./RecordingRow";
import { useLongPress, useRecordingMenu } from "./RecordingMenu";

type Tab = "recs" | "clips";

/** يوم الحاجة بالنسبة للنهارده: عشان نقسّم السجل «النهارده / امبارح / الأسبوع ده / أقدم» */
function bucket(at: number): 0 | 1 | 2 | 3 {
  if (!at) return 3;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const day = 864e5;
  if (at >= start.getTime()) return 0;
  if (at >= start.getTime() - day) return 1;
  if (at >= start.getTime() - 6 * day) return 2;
  return 3;
}
const BUCKETS = ["النهارده", "امبارح", "الأسبوع ده", "أقدم"] as const;

function groups<T extends { at: number }>(list: T[]) {
  const out: { title: (typeof BUCKETS)[number]; items: T[] }[] = [];
  for (const x of list) {
    const title = BUCKETS[bucket(x.at)];
    const last = out[out.length - 1];
    if (last?.title === title) last.items.push(x);
    else out.push({ title, items: [x] });
  }
  return out;
}

/**
 * «السجل» (بدل «سمعتها مؤخرًا» في مكتبتي): تابين.
 * - التلاوات: كل تلاوة اتسمعت فعلًا من أي قسم، الأحدث الأول ومقسومة بالأيام.
 *   اللي لسه مخلصتش عليها شريط تقدّم و«باقي كذا»، والتشغيل بيكمّل من مكانها.
 * - المقتطفات: كل مقطع اتشاف ٣ ثواني على الأقل، والدوسة بتفتح الريل على السجل بنفس الترتيب.
 * محفوظ على الجهاز ده بس (زي المفضلة).
 */
export function HistoryView({ clips }: { clips: ClipCard[] }) {
  const { t, en, toArabicDigits } = useL();
  const h = useHistory();
  const [tab, setTab] = useState<Tab>("recs");

  // ?tab=clips: الرجوع من الريل يفتح على نفس التاب
  useEffect(() => {
    if (new URLSearchParams(location.search).get("tab") === "clips") setTab("clips");
  }, []);
  const pick = (next: Tab) => {
    setTab(next);
    const url = new URL(location.href);
    if (next === "clips") url.searchParams.set("tab", "clips");
    else url.searchParams.delete("tab");
    history.replaceState(history.state, "", url);
  };

  const seen = useMemo(() => {
    const byId = new Map(clips.map((c) => [c.id, c]));
    return h.clips.flatMap((x) => {
      const c = byId.get(x.id);
      return c ? [{ ...c, at: x.at }] : [];
    });
  }, [clips, h.clips]);

  const n = (x: number) => (en ? String(x) : toArabicDigits(x));
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "recs", label: t("التلاوات"), count: h.recs.length },
    { key: "clips", label: t("المقتطفات"), count: seen.length },
  ];

  const clear = async () => {
    const msg = tab === "recs" ? t("تمسح سجل التلاوات؟") : t("تمسح سجل المقتطفات؟");
    if (!(await ask(msg, { confirm: t("امسح"), cancel: t("لا"), danger: true }))) return;
    if (tab === "recs") clearListened();
    else clearSeenClips();
  };
  const hasItems = tab === "recs" ? h.recs.length > 0 : seen.length > 0;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold leading-8">{t("السجل")}</h1>
        {h.ready && hasItems && (
          <button
            type="button"
            onClick={clear}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted transition-colors hover:text-[#E5636B]"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
            </svg>
            {t("مسح السجل")}
          </button>
        )}
      </div>

      <div role="tablist" aria-label={t("السجل")} className="grid grid-cols-2 gap-1 rounded-full border border-line bg-surface p-1">
        {tabs.map((x) => {
          const on = tab === x.key;
          return (
            <button
              key={x.key}
              type="button"
              role="tab"
              id={`tab-${x.key}`}
              aria-selected={on}
              aria-controls={`panel-${x.key}`}
              onClick={() => pick(x.key)}
              className={`flex h-10 items-center justify-center gap-1.5 rounded-full text-sm transition-colors ${
                on ? "bg-accent font-bold text-accent-ink shadow-float" : "font-semibold text-muted hover:text-fg"
              }`}
            >
              {x.label}
              {h.ready && x.count > 0 && (
                <span className={`rounded-full px-1.5 text-[11px] leading-[18px] ${on ? "bg-black/15" : "bg-fg/10"}`}>{n(x.count)}</span>
              )}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex min-h-[40vh] flex-col gap-5">
        {!h.ready ? null : tab === "recs" ? (
          <Recitations entries={h.recs} />
        ) : seen.length === 0 ? (
          <EmptyState
            compact
            icon="clips"
            title={t("لسه مشفتش مقتطفات")}
            body={t("أي مقطع تتفرج عليه ٣ ثواني أو أكتر بيتسجّل هنا.")}
            action={{ href: "/clips", label: t("افتح المقتطفات") }}
          />
        ) : (
          groups(seen).map((g) => (
            <section key={g.title} className="flex flex-col gap-2.5">
              <h2 className="text-[13px] font-bold text-muted">{t(g.title)}</h2>
              <ul className="grid grid-cols-3 gap-2">
                {g.items.map((c) => (
                  <li key={c.id}>
                    <Link href={`/clips?c=${c.id}&from=history`} className="relative block aspect-[9/16] overflow-hidden rounded-2xl bg-fg/5">
                      {c.poster && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.poster} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                      )}
                      <span aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 to-transparent" />
                      <span className="absolute inset-x-2 bottom-2 line-clamp-2 text-[12px] font-semibold leading-[17px] text-[#F4EEE1]">{c.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

    </div>
  );
}

function Recitations({ entries }: { entries: HistoryEntry[] }) {
  const { t } = useL();
  const menu = useRecordingMenu();
  const longPress = useLongPress();
  const progress = useInProgress(40);
  const left = useMemo(() => new Map(progress.filter((p) => p.d > 0 && p.t < p.d - 5).map((p) => [p.rec.id, p])), [progress]);

  if (!entries.length)
    return (
      <EmptyState
        compact
        icon="history"
        title={t("لسه مسمعتش تلاوات")}
        body={t("أي تلاوة تسمعها من أي قسم بتتسجّل هنا، وتقدر تكمّل اللي مخلصتوش من مكانه.")}
        action={{ href: "/", label: t("تصفّح التلاوات") }}
      />
    );

  return (
    <>
      {groups(entries).map((g) => (
        <section key={g.title} className="flex flex-col gap-1">
          <h2 className="pb-1 text-[13px] font-bold text-muted">{t(g.title)}</h2>
          <ul className="flex flex-col">
            {g.items.map(({ rec }) => {
              const p = left.get(rec.id);
              return <RecordingRow key={rec.id} rec={rec} progress={p ? { t: p.t, d: p.d } : undefined} longPress={longPress} onMenu={menu.open} />;
            })}
          </ul>
        </section>
      ))}
      {menu.node}
    </>
  );
}
