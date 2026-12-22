import { toArabicDigits } from "@/lib/format";
import { loadToDownload, type LinkSource } from "@/lib/admin/toDownload";
import { Empty, PageHeader, Tag, type Tone } from "../../ui";
import { AddLinkButton, CopyButton, RemoveButton } from "./controls";

const when = (iso: string) => new Date(iso).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const SOURCE: Record<LinkSource, [string, Tone]> = { facebook: ["فيسبوك", "blue"], youtube: ["يوتيوب", "red"], other: ["رابط", "grey"] };
const act = "inline-flex min-h-9 items-center rounded-full border border-line-strong px-3 text-[13px] font-semibold hover:border-gold/60";

export default async function AdminDownloadsPage(props: { searchParams: Promise<{ url?: string; text?: string }> }) {
  const searchParams = await props.searchParams;
  const items = await loadToDownload();
  // لو الصفحة اتفتحت بـ ?url= (مثلًا من اختصار على الموبايل) النافذة بتفتح والرابط في الخانة على طول
  const initial = searchParams.url || searchParams.text || "";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="للتحميل"
        sub="لقيت تلاوة على فيسبوك أو يوتيوب وانت برا؟ ضيف رابطها من الموبايل. لما تفتح اللابتوب حمّلها وارفعها، ودوس «اتحملت» عشان تتشال من القايمة."
      >
        <AddLinkButton initial={initial} />
      </PageHeader>

      <p className="text-[13px] text-muted">{items.length ? `${toArabicDigits(items.length)} رابط مستني التحميل` : ""}</p>

      {items.length === 0 ? (
        <Empty>مفيش روابط مستنية ✓</Empty>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-line bg-surface px-2">
          <table className="admin-table min-w-[820px]">
            <thead>
              <tr>
                <th>المصدر</th>
                <th>الملاحظة</th>
                <th>الرابط</th>
                <th>اتضاف</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((x) => (
                <tr key={x.key}>
                  <td>
                    <Tag tone={SOURCE[x.source][1]}>{SOURCE[x.source][0]}</Tag>
                  </td>
                  <td className="max-w-[260px]">
                    <span className="block truncate" title={x.note}>
                      {x.note || <span className="text-muted">—</span>}
                    </span>
                  </td>
                  <td className="max-w-[300px]">
                    <a href={x.url} target="_blank" rel="noopener noreferrer" dir="ltr" className="block truncate text-start text-[13px] text-[#C9D2CD] hover:text-gold-soft" title={x.url}>
                      {x.url.replace(/^https?:\/\/(www\.)?/, "")}
                    </a>
                  </td>
                  <td className="whitespace-nowrap text-[13px] text-muted">{when(x.createdAt)}</td>
                  <td>
                    <span className="flex items-center justify-end gap-1.5">
                      <a href={x.url} target="_blank" rel="noopener noreferrer" className={act}>
                        افتح ↗
                      </a>
                      <CopyButton url={x.url} />
                      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- تحميل كامل للصفحة مقصود */}
                      <a href="/admin/recordings?upload=1" className={act}>
                        ارفعه
                      </a>
                      <RemoveButton itemKey={x.key} label="اتحملت ✓" primary />
                      <RemoveButton itemKey={x.key} label="مسح" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
