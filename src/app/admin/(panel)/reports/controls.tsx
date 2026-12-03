"use client";

import { Fragment, useRef, useState, useTransition } from "react";
import { formatDuration } from "@/lib/format";
import { deleteReportAction, resolveReports, type ActionResult } from "../../actions";
import { Tag, type Tone } from "../../ui";

/** مشغّل صغير للتلاوة، وزراير «استمع من الدقيقة» لكل بلاغ فيه دقيقة */
export function ReportPlayer({ audioUrl, youtubeId, times }: { audioUrl?: string; youtubeId?: string; times: number[] }) {
  const audio = useRef<HTMLAudioElement>(null);
  const unique = [...new Set(times)].sort((a, b) => a - b);

  const playFrom = (t: number) => {
    const el = audio.current;
    if (!el) return;
    // قبل الدقيقة بخمس ثواني، عشان تسمع اللي قبل المشكلة
    const go = () => {
      el.currentTime = Math.max(0, t - 5);
      el.play().catch(() => {});
    };
    if (el.readyState >= 1) go();
    else {
      el.addEventListener("loadedmetadata", go, { once: true });
      el.load();
    }
  };

  if (!audioUrl && youtubeId) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">التلاوة دي لسه فيديو:</span>
        <a href={`https://youtu.be/${youtubeId}`} target="_blank" rel="noopener noreferrer" className="text-gold-soft underline-offset-4 hover:underline">
          افتح على يوتيوب
        </a>
        {unique.map((t) => (
          <a
            key={t}
            href={`https://youtu.be/${youtubeId}?t=${Math.max(0, t - 5)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center rounded-full border border-line-strong px-3 text-[13px] tabular-nums text-gold-soft hover:border-gold/50"
          >
            من {formatDuration(t)}
          </a>
        ))}
      </div>
    );
  }
  if (!audioUrl) return null;

  return (
    <div className="flex flex-col gap-2">
      <audio ref={audio} controls preload="none" src={audioUrl} className="h-10 w-full max-w-xl [color-scheme:dark]" aria-label="استماع للتلاوة" />
      {unique.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {unique.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => playFrom(t)}
              className="min-h-9 rounded-full border border-line-strong px-3 text-[13px] tabular-nums text-gold-soft hover:border-gold/50"
            >
              استمع من {formatDuration(t)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function useAction() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const run = (fn: () => Promise<ActionResult>) => start(async () => setResult(await fn()));
  return { pending, result, run };
}

export function ResolveButton({ recordingId, count }: { recordingId: string; count: number }) {
  const { pending, result, run } = useAction();
  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => resolveReports(recordingId))}
        className="min-h-9 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-40"
      >
        {pending ? "بيتمسح…" : count > 1 ? `اتحلّت ✓ (${count.toLocaleString("ar-EG")})` : "اتحلّت ✓"}
      </button>
      {result && !result.ok && <span className="text-sm text-[#E5636B]">{result.message}</span>}
    </span>
  );
}

export function DeleteReportButton({ reportKey }: { reportKey: string }) {
  const { pending, result, run } = useAction();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => deleteReportAction(reportKey))}
      title={result && !result.ok ? result.message : undefined}
      className="min-h-8 px-2 text-xs text-muted underline-offset-4 hover:text-text hover:underline disabled:opacity-40"
    >
      {pending ? "…" : result && !result.ok ? "فشل، جرّب تاني" : "تجاهل"}
    </button>
  );
}

export interface ReportRow {
  recordingId: string;
  title: string;
  category: string;
  missing: boolean;
  href?: string;
  editHref: string;
  audioUrl?: string;
  youtubeId?: string;
  latest: string;
  reports: { key: string; reason: string; label: string; tone: Tone; at?: number; atLabel?: string; note?: string; meta: string }[];
}

/** البلاغات في جدول: صف لكل تلاوة، ودوسة على الصف بتفتح تفاصيل بلاغاتها والمشغّل */
export function ReportsTable({ rows }: { rows: ReportRow[] }) {
  const [open, setOpen] = useState<string | null>(rows.length === 1 ? rows[0].recordingId : null);
  return (
    <div className="overflow-x-auto rounded-3xl border border-line bg-surface px-2">
      <table className="admin-table min-w-[900px]">
        <thead>
          <tr>
            <th className="w-12">العدد</th>
            <th>التلاوة</th>
            <th>المشكلة</th>
            <th>آخر بلاغ</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((g) => {
            const isOpen = open === g.recordingId;
            const reasons = [...new Map(g.reports.map((x) => [x.reason, x])).values()];
            const times = g.reports.map((x) => x.at).filter((t): t is number => !!t);
            return (
              <Fragment key={g.recordingId}>
                <tr className={`cursor-pointer ${isOpen ? "bg-gold/[.05]" : ""}`} onClick={() => setOpen(isOpen ? null : g.recordingId)}>
                  <td>
                    <b className={`flex h-9 w-9 items-center justify-center rounded-xl tabular-nums ${g.reports.length > 1 ? "bg-[#E5636B] text-[#fff]" : "bg-line-strong"}`}>
                      {g.reports.length.toLocaleString("ar-EG")}
                    </b>
                  </td>
                  <td className="max-w-[320px]">
                    <span className="flex min-w-0 flex-col">
                      <b className="truncate font-medium">{g.title}</b>
                      <span className={`text-xs ${g.missing ? "text-[#F0A49E]" : "text-muted"}`}>{g.missing ? "مبقتش ظاهرة على الموقع" : g.category}</span>
                    </span>
                  </td>
                  <td>
                    <span className="flex flex-wrap gap-1">
                      {reasons.map((x) => (
                        <Tag key={x.reason} tone={x.tone}>
                          {x.label}
                        </Tag>
                      ))}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-[13px] text-muted">{g.latest}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <span className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOpen(isOpen ? null : g.recordingId)}
                        aria-expanded={isOpen}
                        className="min-h-9 rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60"
                      >
                        {isOpen ? "قفل" : "التفاصيل"}
                      </button>
                      <a href={g.editHref} className="min-h-9 content-center rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60">
                        عدّلها
                      </a>
                      <ResolveButton recordingId={g.recordingId} count={g.reports.length} />
                    </span>
                  </td>
                </tr>
                {isOpen && (
                  <tr>
                    <td colSpan={5} className="bg-ink/50">
                      <div className="flex flex-col gap-3 py-1">
                        <ul className="flex flex-col gap-2">
                          {g.reports.map((x) => (
                            <li key={x.key} className="flex flex-wrap items-start justify-between gap-2 text-[13px]">
                              <span className="flex min-w-0 flex-col gap-0.5">
                                <span className="flex flex-wrap items-center gap-2">
                                  <Tag tone={x.tone}>{x.label}</Tag>
                                  {x.atLabel && <span className="tabular-nums text-gold-soft">عند {x.atLabel}</span>}
                                  {x.note && <span className="text-[#C9D2CD]">«{x.note}»</span>}
                                </span>
                                <span className="text-xs text-muted">{x.meta}</span>
                              </span>
                              <DeleteReportButton reportKey={x.key} />
                            </li>
                          ))}
                        </ul>
                        {!g.missing && <ReportPlayer audioUrl={g.audioUrl} youtubeId={g.youtubeId} times={times} />}
                        {g.href && (
                          <a href={g.href} target="_blank" rel="noreferrer" className="self-start text-[13px] font-semibold text-gold-soft hover:underline">
                            افتح صفحة التلاوة ↗
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
