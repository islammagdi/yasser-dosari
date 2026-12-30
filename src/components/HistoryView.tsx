"use client";

import { useEffect, useMemo, useState } from "react";
import { useL } from "@/lib/i18n/client";
import Link from "@/lib/i18n/nav";
import { ask } from "@/lib/confirm";
import { clearListened, clearSeenClips, useHistory, type HistoryEntry } from "@/lib/useHistory";
import { useInProgress } from "@/lib/useProgress";
import type { ClipCard } from "./ClipOfDay";
import { EmptyState } from "./EmptyState";
import { usePlayer } from "./PlayerProvider";
import { RecordingCover } from "./RecordingCover";
import { useLongPress, useRecordingMenu } from "./RecordingMenu";
import { PauseIcon, PlayIcon } from "./icons";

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
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold leading-8">{t("السجل")}</h1>
        <p className="text-sm leading-6 text-muted">{t("اللي سمعته وشفته على الجهاز ده.")}</p>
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

      {h.ready && hasItems && (
        <button type="button" onClick={clear} className="self-center py-2 text-[13px] font-semibold text-muted hover:text-[#E5636B]">
          {tab === "recs" ? t("امسح سجل التلاوات") : t("امسح سجل المقتطفات")}
        </button>
      )}
    </div>
  );
}

function Recitations({ entries }: { entries: HistoryEntry[] }) {
  const { t, en, recTitle, recSubtitle, formatDuration } = useL();
  const player = usePlayer();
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
              const cur = player.current?.id === rec.id;
              const playing = cur && player.isPlaying;
              const sub = p
                ? en
                  ? `${formatDuration(p.d - p.t)} left`
                  : `باقي ${formatDuration(p.d - p.t)}`
                : [recSubtitle(rec), rec.durationSec ? formatDuration(rec.durationSec) : ""].filter(Boolean).join(" · ");
              return (
                <li key={rec.id} className="flex items-center gap-3 py-2" {...longPress(() => menu.open(rec))}>
                  <span className="relative flex-none overflow-hidden rounded-xl">
                    <RecordingCover recording={rec} sizes="56px" className="h-14 w-14" />
                    {p && (
                      <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-black/40">
                        <span className="absolute inset-y-0 start-0 bg-[#E7CD94]" style={{ width: `${Math.min(100, (p.t / p.d) * 100)}%` }} />
                      </span>
                    )}
                  </span>
                  <Link href={`/${rec.category}/${rec.id}`} className="flex min-w-0 flex-1 select-none flex-col [-webkit-touch-callout:none]">
                    <span className={`truncate text-[15px] font-semibold leading-[21px] ${cur ? "text-gold-soft" : ""}`}>{recTitle(rec)}</span>
                    <span className={`truncate text-xs leading-5 ${p ? "text-gold-soft" : "text-muted"}`}>{sub}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => (cur ? player.toggle() : player.playQueue([rec], 0, p?.t))}
                    aria-label={`${playing ? t("إيقاف") : p ? t("كمّل") : t("تشغيل")} ${recTitle(rec)}`}
                    className={`grid h-10 w-10 flex-none place-items-center rounded-full border ${cur ? "border-accent bg-accent text-[#fff] dark:text-accent-ink" : "border-line"}`}
                  >
                    {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {menu.node}
    </>
  );
}
