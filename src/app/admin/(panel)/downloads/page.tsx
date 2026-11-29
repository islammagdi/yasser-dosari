import Link from "next/link";
import { toArabicDigits } from "@/lib/format";
import { loadToDownload, type LinkSource } from "@/lib/admin/toDownload";
import { AddLinkForm, CopyButton, RemoveButton } from "./controls";

const when = (iso: string) => new Date(iso).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });

const SOURCE: Record<LinkSource, string> = { facebook: "فيسبوك", youtube: "يوتيوب", other: "رابط" };

export default async function AdminDownloadsPage({ searchParams }: { searchParams: { url?: string; text?: string } }) {
  const items = await loadToDownload();
  // لو الصفحة اتفتحت بـ ?url= (مثلًا من اختصار على الموبايل) الرابط بيتحط في الخانة على طول
  const initial = searchParams.url || searchParams.text || "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-4xl font-bold">للتحميل</h1>
        <p className="max-w-2xl leading-7 text-muted">
          لقيت تلاوة على فيسبوك أو يوتيوب وانت بره؟ الزق رابطها هنا من الموبايل. لما تفتح اللابتوب، حمّلها واعمل الكوفر وارفعها، وبعدين اضغط «اتحملت» علشان تتشال من القايمة.
        </p>
      </div>

      <AddLinkForm initial={initial} />

      <h2 className="font-display text-2xl font-bold">
        {items.length === 0 ? "مفيش روابط مستنية" : `مستني التحميل (${toArabicDigits(items.length)})`}
      </h2>

      {items.length > 0 && (
        <ul className="flex flex-col gap-3">
          {items.map((x) => (
            <li key={x.key} className="glass-card flex flex-col gap-3 rounded-3xl p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full bg-gold/15 px-3 py-1 font-semibold text-gold-soft">{SOURCE[x.source]}</span>
                <span className="text-muted">{when(x.createdAt)}</span>
              </div>
              {x.note && <p className="font-semibold leading-7">{x.note}</p>}
              <a href={x.url} target="_blank" rel="noopener noreferrer" dir="ltr" className="break-all text-start text-sm text-gold-soft underline-offset-4 hover:underline">
                {x.url}
              </a>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={x.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-9 rounded-full border border-line-strong px-3 py-1.5 text-sm text-gold-soft hover:border-gold/50"
                >
                  افتح
                </a>
                <CopyButton url={x.url} />
                <Link href="/admin/upload" className="min-h-9 rounded-full border border-line-strong px-3 py-1.5 text-sm text-gold-soft hover:border-gold/50">
                  رفع تسجيل
                </Link>
                <RemoveButton itemKey={x.key} label="اتحملت ✓" primary />
                <RemoveButton itemKey={x.key} label="مسح" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
