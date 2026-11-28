import Link from "next/link";
import { fromEntry, loadCatalog } from "@/lib/admin/catalog";
import { adminManifest } from "@/lib/admin/manifest";
import { fetchYoutubeMushaf } from "@/lib/api/youtube";
import { normalizeArabic } from "@/lib/format";
import { surahsMentioned } from "@/lib/surahIndex";
import { EntryTableRow, PendingList, RefreshManifestButton, SyncButton } from "./rows";

// جلب البلاي ليستات من يوتيوب (زرار الإنشاء) ممكن ياخد وقت
export const maxDuration = 60;

const PAGE_SIZE = 30;
const SECTIONS = [
  { value: "", label: "كل الأقسام" },
  { value: "fard", label: "الفروض" },
  { value: "taraweeh", label: "التراويح" },
  { value: "lectures", label: "الخطب والمحاضرات" },
  { value: "rare", label: "تلاوات نادرة" },
  { value: "nocover", label: "من غير غلاف" },
];
const STATUSES = [
  { value: "", label: "ظاهر ومخفي" },
  { value: "visible", label: "الظاهر بس" },
  { value: "hidden", label: "المخفي بس" },
];
const SURAH_FILTERS = [
  { value: "", label: "السور: الكل" },
  { value: "none", label: "مش مربوطة بسورة" },
  { value: "linked", label: "مربوطة بسورة" },
  { value: "manual", label: "مربوطة يدوي" },
  { value: "auto", label: "مربوطة من الوصف" },
];
/** الخطب والدروس مش متوقع إنها تبقى مربوطة بسورة */
const NEEDS_SURAH = new Set(["fard", "taraweeh", "rare"]);
const SORTS = [
  { value: "", label: "المضاف حديثًا" },
  { value: "oldest", label: "المضاف قديمًا" },
  { value: "date", label: "تاريخ الصلاة (الأحدث)" },
  { value: "title", label: "العنوان (أ–ي)" },
];
/** رقم من التاريخ الهجري للترتيب (التراويح: الليلة في رمضان) */
const hijriKey = (e: { hijriYear?: number; hijriMonth?: number; hijriDay?: number; night?: number }) =>
  e.hijriYear ? e.hijriYear * 10000 + (e.hijriMonth ?? (e.night ? 9 : 0)) * 100 + (e.hijriDay ?? e.night ?? 0) : 0;
const AUDIO_BASE = (process.env.AUDIO_BASE_URL ?? "").replace(/\/$/, "");

interface Props {
  searchParams: { tab?: string; q?: string; cat?: string; status?: string; sort?: string; page?: string; surah?: string };
}

export default async function AdminRecordingsPage({ searchParams }: Props) {
  const [catalog, manifest, mushaf] = await Promise.all([loadCatalog(), adminManifest(), fetchYoutubeMushaf().catch(() => [])]);
  const items = catalog?.items ?? {};
  // فيديوهات المصحف (المركز السعودي) ليها مكانها في قسم المصحف، فمش محتاجة تصنيف
  const mushafIds = new Set(mushaf.map((r) => r.id.replace(/^yt-mushaf-/, "")));
  const pending = Object.entries(manifest).filter(([id]) => !items[id] && !mushafIds.has(id));
  const tab = searchParams.tab === "all" ? "all" : "pending";

  const tabLink = (t: string, label: string) => (
    <Link
      href={`/admin/recordings?tab=${t}`}
      className={`min-h-11 rounded-full px-5 py-2.5 text-sm font-semibold ${tab === t ? "bg-accent text-accent-ink" : "border border-line-strong text-muted hover:text-text"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-4xl font-bold">التسجيلات</h1>
        <p className="text-muted">الموقع يعرض التسجيلات الموجودة في الكتالوج فقط، كلٌّ في قسمه.</p>
      </div>

      {!catalog && (
        <section className="flex flex-col gap-3 rounded-2xl border border-gold/40 bg-gold/5 p-5">
          <p className="leading-7">
            الكتالوج لم يُنشأ بعد، والموقع ما زال يعرض التسجيلات من بلاي ليستات يوتيوب. اضغط الزر لإنشاء الكتالوج من التقسيم الحالي، وكل التسجيلات الظاهرة الآن ستبقى في أقسامها.
          </p>
          <SyncButton label="إنشاء الكتالوج من البلاي ليستات" />
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {tabLink("pending", `بانتظار التصنيف (${pending.length})`)}
        {tabLink("all", `كل التسجيلات (${Object.keys(items).length})`)}
      </div>

      {tab === "pending" ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <span>التسجيلات المرفوعة على R2 وليست في الكتالوج بعد. لا تظهر للزوار حتى تصنّفها.</span>
            <RefreshManifestButton />
          </div>
          {pending.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line-strong p-8 text-center text-muted">لا توجد تسجيلات جديدة.</p>
          ) : (
            <PendingList
              items={pending.map(([id, meta]) => ({
                id,
                title: meta.title,
                duration: meta.duration,
                audioUrl: meta.file && AUDIO_BASE ? `${AUDIO_BASE}/${meta.file}` : undefined,
              }))}
            />
          )}
        </section>
      ) : (
        <AllTab items={items} manifest={manifest} searchParams={searchParams} />
      )}

      {catalog && (
        <details className="text-sm text-muted">
          <summary className="cursor-pointer">أدوات</summary>
          <div className="mt-3 flex flex-col gap-2">
            <p>إضافة أي فيديو موجود في بلاي ليستات القناة وغير موجود في الكتالوج (لا يغيّر التسجيلات الموجودة).</p>
            <SyncButton label="إضافة الناقص من البلاي ليستات" />
          </div>
        </details>
      )}
    </div>
  );
}

function AllTab({
  items,
  manifest,
  searchParams,
}: {
  items: Record<string, import("@/lib/admin/catalog").CatalogEntry>;
  manifest: import("@/lib/api/youtube").AudioManifest;
  searchParams: Props["searchParams"];
}) {
  // الغلاف: صورة يوتيوب للفيديوهات، والصورة المرفوعة للتسجيلات الخاصة
  const coverOf = (id: string, e: import("@/lib/admin/catalog").CatalogEntry): string | null => {
    if (id.startsWith("custom-")) return manifest[id]?.image && AUDIO_BASE ? `${AUDIO_BASE}/${manifest[id].image}` : null;
    return e.imageUrl ?? null;
  };
  const q = normalizeArabic(searchParams.q ?? "");
  // cat=hidden من اللينكات القديمة بقت status=hidden
  const legacyHidden = searchParams.cat === "hidden";
  const cat = legacyHidden ? "" : searchParams.cat ?? "";
  const status = legacyHidden ? "hidden" : searchParams.status ?? "";
  const sort = searchParams.sort ?? "";
  const surahFilter = searchParams.surah ?? "";
  const page = Math.max(1, Number(searchParams.page) || 1);

  // السور اللي الموقع شايفها لكل تسجيل: اللي اتكتبت يدوي، أو اللي اتقرت من العنوان والوصف
  const surahInfo = new Map(
    Object.entries(items).map(([id, e]) => {
      const list = surahsMentioned(fromEntry(id, e));
      const source: "manual" | "auto" | "none" = e.surahs?.length ? "manual" : list.length ? "auto" : "none";
      return [id, { list, source }] as const;
    }),
  );
  const tally = { linked: 0, none: 0 };
  for (const [id, e] of Object.entries(items)) {
    if (e.hidden || !NEEDS_SURAH.has(e.category)) continue;
    if (surahInfo.get(id)!.source === "none") tally.none++;
    else tally.linked++;
  }

  const rows = Object.entries(items)
    .filter(([id, e]) => {
      const src = surahInfo.get(id)!.source;
      if (surahFilter === "none" && src !== "none") return false;
      if (surahFilter === "linked" && src === "none") return false;
      if ((surahFilter === "manual" || surahFilter === "auto") && src !== surahFilter) return false;
      if (status === "hidden" && !e.hidden) return false;
      if (status === "visible" && e.hidden) return false;
      if (cat === "nocover") {
        if (coverOf(id, e)) return false;
      } else if (cat && e.category !== cat) return false;
      if (!q) return true;
      return normalizeArabic(`${id} ${e.title} ${e.subtitle ?? ""} ${e.searchText ?? ""}`).includes(q);
    })
    .sort(([, a], [, b]) => {
      const added = (b.addedAt ?? "").localeCompare(a.addedAt ?? "");
      if (sort === "oldest") return -added;
      if (sort === "date") return hijriKey(b) - hijriKey(a) || added;
      if (sort === "title") return a.title.localeCompare(b.title, "ar");
      return added;
    });
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const link = (p: number) =>
    `/admin/recordings?tab=all&q=${encodeURIComponent(searchParams.q ?? "")}&cat=${cat}&status=${status}&surah=${surahFilter}&sort=${sort}&page=${p}`;
  const noneLink = `/admin/recordings?tab=all&status=visible&surah=none`;

  return (
    <section className="flex flex-col gap-3">
      <form className="flex flex-wrap gap-2" action="/admin/recordings">
        <input type="hidden" name="tab" value="all" />
        <input
          name="q"
          defaultValue={searchParams.q}
          placeholder="ابحث بالعنوان أو السورة أو الـ ID"
          className="min-h-11 flex-1 rounded-xl border border-line-strong bg-ink px-4 text-text"
        />
        <select name="cat" defaultValue={cat} className="min-h-11 rounded-xl border border-line-strong bg-ink px-3 text-text">
          {SECTIONS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select name="status" defaultValue={status} aria-label="الحالة" className="min-h-11 rounded-xl border border-line-strong bg-ink px-3 text-text">
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select name="surah" defaultValue={surahFilter} aria-label="الربط بالسور" className="min-h-11 rounded-xl border border-line-strong bg-ink px-3 text-text">
          {SURAH_FILTERS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select name="sort" defaultValue={sort} aria-label="الترتيب" className="min-h-11 rounded-xl border border-line-strong bg-ink px-3 text-text">
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <button type="submit" className="min-h-11 rounded-full border border-gold/50 px-5 text-sm font-semibold text-gold-soft">
          بحث
        </button>
      </form>
      <p className="text-sm text-muted">
        {rows.length} نتيجة · التلاوات الظاهرة (فروض وتراويح ونادرة): {tally.linked} مربوطة بسورة،{" "}
        <Link href={noneLink} className="font-semibold text-gold-soft underline-offset-4 hover:underline">
          {tally.none} مش مربوطة
        </Link>{" "}
        (مش بتظهر في صفحات السور)
      </p>
      {/* جدول: على الموبايل بيتسحب بالعرض */}
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[1000px] text-sm">
          <thead className="bg-fg/5 text-start text-xs text-muted">
            <tr>
              {["الغلاف", "العنوان", "الوصف", "السور", "التاريخ", "القسم", "الحالة", ""].map((h, i) => (
                <th key={i} scope="col" className="px-3 py-2.5 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(([id, e]) => (
              <EntryTableRow key={id} id={id} entry={e} cover={coverOf(id, e)} surahs={surahInfo.get(id)!} />
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav className="flex items-center gap-3 text-sm">
          {page > 1 && <Link href={link(page - 1)} className="min-h-11 px-3 py-2.5 text-gold-soft">السابق</Link>}
          <span className="text-muted">صفحة {page} من {pages}</span>
          {page < pages && <Link href={link(page + 1)} className="min-h-11 px-3 py-2.5 text-gold-soft">التالي</Link>}
        </nav>
      )}
    </section>
  );
}
