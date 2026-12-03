import Link from "next/link";
import type { Recording } from "@/types";
import { recordings } from "@/lib/api";
import { CATEGORIES, getCategory } from "@/lib/categories";
import { formatDuration, toArabicDigits } from "@/lib/format";
import { loadReportGroups } from "@/lib/admin/reports";
import { reasonLabel } from "@/lib/reportReasons";
import { card, chip, Empty, PageHeader, Tag, type Tone } from "../../ui";
import { DeleteReportButton, ReportPlayer, ResolveButton } from "./controls";

const when = (iso: string) => new Date(iso).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** نوع الجهاز بكلمتين من الـ user agent */
function device(ua?: string): string {
  if (!ua) return "";
  const os = /iPhone|iPad/.test(ua) ? "آيفون" : /Android/.test(ua) ? "أندرويد" : /Windows/.test(ua) ? "ويندوز" : /Mac OS/.test(ua) ? "ماك" : /Web0S|webOS|SmartTV|Tizen/i.test(ua) ? "تلفزيون" : "";
  const browser = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return [os, browser].filter(Boolean).join("، ");
}

const REASON_TONE: Record<string, Tone> = { audio: "red", quality: "orange", info: "orange", category: "orange", duplicate: "grey", other: "grey" };
const REASON_GROUPS = [
  { key: "audio", label: "الصوت", match: ["audio", "quality"] },
  { key: "info", label: "بيانات غلط", match: ["info", "category", "duplicate"] },
  { key: "other", label: "حاجة تانية", match: ["other"] },
];

export default async function AdminReportsPage({ searchParams }: { searchParams: { r?: string } }) {
  const all = await loadReportGroups();
  const group = REASON_GROUPS.find((g) => g.key === searchParams.r);
  const groups = group ? all.filter((g) => g.reports.some((x) => group.match.includes(x.reason))) : all;
  const total = all.reduce((a, g) => a + g.reports.length, 0);

  // بيانات التلاوات (العنوان والصوت) من نفس المصدر اللي الموقع بيعرض منه
  const lists = await Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug }).catch(() => [] as Recording[])));
  const byId = new Map(lists.flat().map((r) => [r.id, r]));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="البلاغات"
        sub="مشاكل بلّغ عنها الزوار من صفحة التلاوة، متجمعة حسب التلاوة. بعد ما تصلّح دوس «اتحلّت» وبلاغاتها تتمسح، ولو بلاغ مش مشكلة حقيقية دوس «تجاهل» جنبه."
      />

      {all.length > 0 && (
        <nav aria-label="فلتر" className="flex flex-wrap gap-2">
          <Link href="/admin/reports" aria-current={!group ? "page" : undefined} className={chip(!group)}>
            الكل <span className={!group ? "opacity-70" : "text-muted"}>{toArabicDigits(total)}</span>
          </Link>
          {REASON_GROUPS.map((rg) => {
            const n = all.reduce((a, g) => a + g.reports.filter((x) => rg.match.includes(x.reason)).length, 0);
            if (!n) return null;
            return (
              <Link key={rg.key} href={`/admin/reports?r=${rg.key}`} aria-current={group === rg ? "page" : undefined} className={chip(group === rg)}>
                {rg.label} <span className={group === rg ? "opacity-70" : "text-muted"}>{toArabicDigits(n)}</span>
              </Link>
            );
          })}
        </nav>
      )}

      {groups.length === 0 ? (
        <Empty>مفيش بلاغات دلوقتي ✓</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {groups.map((g) => {
            const r = byId.get(g.recordingId);
            const category = getCategory(g.category);
            const times = g.reports.map((x) => x.at).filter((t): t is number => !!t);
            const reasons = [...new Set(g.reports.map((x) => x.reason))];
            return (
              <li key={g.recordingId} className={`${card} flex flex-col gap-4 p-5`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <b
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg tabular-nums ${g.reports.length > 1 ? "bg-[#E5636B] text-[#fff]" : "bg-line-strong"}`}
                      aria-label={`${g.reports.length} بلاغ`}
                    >
                      {toArabicDigits(g.reports.length)}
                    </b>
                    <span className="flex min-w-0 flex-col">
                      <b className="truncate text-[15px]">{r?.title ?? g.recordingId}</b>
                      <span className="text-xs text-muted">{category?.title}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {reasons.map((x) => (
                      <Tag key={x} tone={REASON_TONE[x] ?? "grey"}>
                        {reasonLabel(x)}
                      </Tag>
                    ))}
                  </div>
                </div>
                {!r && <span className="text-sm text-[#F0A49E]">التلاوة دي مبقتش ظاهرة على الموقع (اتمسحت أو اتخفت).</span>}

                <ul className="flex flex-col gap-2 rounded-2xl bg-ink/60 p-3">
                  {g.reports.map((x) => (
                    <li key={x.key} className="flex flex-wrap items-start justify-between gap-2 border-b border-line/50 pb-2 text-[13px] last:border-0 last:pb-0">
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <Tag tone={REASON_TONE[x.reason] ?? "grey"}>{reasonLabel(x.reason)}</Tag>
                          {x.at ? <span className="tabular-nums text-gold-soft">عند {formatDuration(x.at)}</span> : null}
                          {x.note && <span className="text-[#C9D2CD]">«{x.note}»</span>}
                        </span>
                        <span className="text-xs text-muted">
                          {when(x.createdAt)}
                          {device(x.ua) && ` · ${device(x.ua)}`}
                        </span>
                      </div>
                      <DeleteReportButton reportKey={x.key} />
                    </li>
                  ))}
                </ul>

                {r && <ReportPlayer audioUrl={r.audioUrl || undefined} youtubeId={r.youtubeId} times={times} />}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {r && (
                    <Link href={`/${r.category}/${encodeURIComponent(r.id)}`} target="_blank" className="inline-flex min-h-9 items-center rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60">
                      افتح التلاوة ↗
                    </Link>
                  )}
                  <Link
                    href={`/admin/recordings?q=${encodeURIComponent(g.recordingId.replace(/^yt-/, ""))}`}
                    className="inline-flex min-h-9 items-center rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60"
                  >
                    عدّلها
                  </Link>
                  <ResolveButton recordingId={g.recordingId} count={g.reports.length} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
