import Link from "next/link";
import type { Recording } from "@/types";
import { recordings } from "@/lib/api";
import { CATEGORIES, getCategory } from "@/lib/categories";
import { formatDuration, toArabicDigits } from "@/lib/format";
import { loadReportGroups } from "@/lib/admin/reports";
import { reasonLabel } from "@/lib/reportReasons";
import { chip, Empty, PageHeader, type Tone } from "../../ui";
import { ReportsTable } from "./controls";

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

export default async function AdminReportsPage(props: { searchParams: Promise<{ r?: string }> }) {
  const searchParams = await props.searchParams;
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
        <ReportsTable
          rows={groups.map((g) => {
            const r = byId.get(g.recordingId);
            return {
              recordingId: g.recordingId,
              title: r?.title ?? g.recordingId,
              category: getCategory(g.category)?.title ?? "",
              missing: !r,
              href: r ? `/${r.category}/${encodeURIComponent(r.id)}` : undefined,
              editHref: `/admin/recordings?q=${encodeURIComponent(g.recordingId.replace(/^yt-/, ""))}`,
              audioUrl: r?.audioUrl || undefined,
              youtubeId: r?.youtubeId,
              latest: when(new Date(g.latest).toISOString()),
              reports: g.reports.map((x) => ({
                key: x.key,
                reason: x.reason,
                label: reasonLabel(x.reason),
                tone: REASON_TONE[x.reason] ?? "grey",
                at: x.at,
                atLabel: x.at ? formatDuration(x.at) : undefined,
                note: x.note,
                meta: [when(x.createdAt), device(x.ua)].filter(Boolean).join(" · "),
              })),
            };
          })}
        />
      )}
    </div>
  );
}
