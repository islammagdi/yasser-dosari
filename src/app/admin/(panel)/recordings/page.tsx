import Link from "next/link";
import { fromEntry, loadCatalog, type CatalogEntry } from "@/lib/admin/catalog";
import { adminManifest } from "@/lib/admin/manifest";
import { fetchYoutubeMushaf } from "@/lib/api/youtube";
import { hijriDateLabel, normalizeRecording } from "@/lib/labels";
import { normalizeArabic } from "@/lib/format";
import { surahsMentioned } from "@/lib/surahIndex";
import { chip, Empty, input, PageHeader } from "../../ui";
import { UploadButton } from "./Modals";
import { sectionOf } from "./sections";
import { EntryTable, PendingTable } from "./Tables";
import { RefreshManifestButton, SyncButton } from "./Tools";

// جلب البلاي ليستات من يوتيوب (زرار الإنشاء) ممكن ياخد وقت
export const maxDuration = 60;

const PAGE_SIZE = 40;
const SORTS = [
  { value: "", label: "المضاف حديثًا" },
  { value: "oldest", label: "المضاف قديمًا" },
  { value: "date", label: "تاريخ الصلاة (الأحدث)" },
  { value: "title", label: "العنوان (أ–ي)" },
];
/** الخطب والدروس مش متوقع إنها تبقى مربوطة بسورة */
const NEEDS_SURAH = new Set(["fard", "taraweeh", "rare"]);
/** رقم من التاريخ الهجري للترتيب (التراويح: الليلة في رمضان) */
const hijriKey = (e: { hijriYear?: number; hijriMonth?: number; hijriDay?: number; night?: number }) =>
  e.hijriYear ? e.hijriYear * 10000 + (e.hijriMonth ?? (e.night ? 9 : 0)) * 100 + (e.hijriDay ?? e.night ?? 0) : 0;
const AUDIO_BASE = (process.env.AUDIO_BASE_URL ?? "").replace(/\/$/, "");
const n = (v: number) => v.toLocaleString("ar-EG");

interface Params {
  tab?: string;
  q?: string;
  cat?: string;
  status?: string;
  sort?: string;
  page?: string;
  surah?: string;
  upload?: string;
}

export default async function AdminRecordingsPage(props: { searchParams: Promise<Params> }) {
  const sp = await props.searchParams;
  const [catalog, manifest, mushaf] = await Promise.all([loadCatalog(), adminManifest(), fetchYoutubeMushaf().catch(() => [])]);
  const items = catalog?.items ?? {};
  // فيديوهات المصحف (المركز السعودي) ليها مكانها في قسم المصحف، فمش محتاجة تصنيف
  const mushafIds = new Set(mushaf.map((r) => r.id.replace(/^yt-mushaf-/, "")));
  const pendingList = Object.entries(manifest)
    .filter(([id]) => !items[id] && !mushafIds.has(id))
    .sort(([, a], [, b]) => (b.uploadedAt ?? "").localeCompare(a.uploadedAt ?? ""));
  const isPending = sp.tab === "pending";

  // الغلاف: صورة يوتيوب للفيديوهات، والصورة المرفوعة للتسجيلات الخاصة
  const coverOf = (id: string, e: CatalogEntry): string | null => {
    if (id.startsWith("custom-")) return manifest[id]?.image && AUDIO_BASE ? `${AUDIO_BASE}/${manifest[id].image}` : null;
    return e.imageUrl ?? null;
  };
  // السور اللي الموقع شايفها لكل تسجيل: اللي اتكتبت يدوي، أو اللي اتقرت من العنوان والوصف
  const surahInfo = new Map(
    Object.entries(items).map(([id, e]) => {
      const list = surahsMentioned(fromEntry(id, e));
      const source: "manual" | "auto" | "none" = e.surahs?.length ? "manual" : list.length ? "auto" : "none";
      return [id, { list, source }] as const;
    }),
  );

  const entries = Object.entries(items);
  const count = (fn: (id: string, e: CatalogEntry) => boolean) => entries.filter(([id, e]) => fn(id, e)).length;
  // cat=hidden من اللينكات القديمة بقت status=hidden
  const cat = sp.cat === "hidden" ? "" : sp.cat ?? "";
  const status = sp.cat === "hidden" ? "hidden" : sp.status ?? "";
  const surahFilter = sp.surah ?? "";

  const FILTERS: { label: string; n: number; href: string; on: boolean }[] = [
    { label: "الكل", n: entries.length, href: "/admin/recordings", on: !isPending && !cat && !status && !surahFilter },
    { label: "مستنية تصنيف", n: pendingList.length, href: "/admin/recordings?tab=pending", on: isPending },
    ...(
      [
        ["fard", "فروض"],
        ["taraweeh", "تراويح"],
        ["lectures:khutbah", "خطب"],
        ["lectures:lesson", "دروس"],
        ["rare", "نادرة"],
      ] as const
    ).map(([v, label]) => ({ label, n: count((_, e) => sectionOf(e) === v), href: `/admin/recordings?cat=${v}`, on: !isPending && cat === v && !status && !surahFilter })),
    { label: "من غير غلاف", n: count((id, e) => !e.hidden && !coverOf(id, e)), href: "/admin/recordings?cat=nocover&status=visible", on: !isPending && cat === "nocover" },
    {
      label: "من غير سور",
      n: count((id, e) => !e.hidden && NEEDS_SURAH.has(e.category) && surahInfo.get(id)!.source === "none"),
      href: "/admin/recordings?surah=none&status=visible",
      on: !isPending && surahFilter === "none" && !cat,
    },
    { label: "مخفي", n: count((_, e) => !!e.hidden), href: "/admin/recordings?status=hidden", on: !isPending && status === "hidden" && !cat && !surahFilter },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="التسجيلات" sub="كل تلاوات الموقع في مكان واحد. اللي نزل من يوتيوب أو رفعته ولسه ملوش قسم بيستنى في «مستنية تصنيف» ومش بيظهر للزوار.">
        <UploadButton autoOpen={sp.upload === "1"} />
      </PageHeader>

      {!catalog && (
        <section className="flex flex-col gap-3 rounded-3xl border border-gold/40 bg-gold/[.05] p-5">
          <p className="leading-7">
            الكتالوج لسه متعملش، والموقع بيعرض التسجيلات من بلاي ليستات يوتيوب. دوس الزرار عشان يتعمل من التقسيم الحالي، وكل التسجيلات الظاهرة هتفضل في أقسامها.
          </p>
          <SyncButton label="إنشاء الكتالوج من البلاي ليستات" />
        </section>
      )}

      <nav aria-label="فلاتر" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link key={f.label} href={f.href} aria-current={f.on ? "page" : undefined} className={chip(f.on)}>
            {f.label} <span className={f.on ? "opacity-70" : "text-muted"}>{n(f.n)}</span>
          </Link>
        ))}
      </nav>

      {isPending ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <span>سمّع التسجيل، ودوس «صنّف» تختار قسمه. لحد ما يتصنّف مش بيظهر للزوار.</span>
            <RefreshManifestButton />
          </div>
          {pendingList.length === 0 ? (
            <Empty>مفيش تسجيلات مستنية تصنيف ✓</Empty>
          ) : (
            <PendingTable
              rows={pendingList.map(([id, meta]) => ({
                id,
                title: meta.title,
                duration: meta.duration,
                uploadedAt: meta.uploadedAt,
                audioUrl: meta.file && AUDIO_BASE ? `${AUDIO_BASE}/${meta.file}` : undefined,
              }))}
            />
          )}
        </section>
      ) : (
        <AllList entries={entries} coverOf={coverOf} surahInfo={surahInfo} sp={sp} cat={cat} status={status} surahFilter={surahFilter} />
      )}

      {catalog && (
        <details className="text-sm text-muted">
          <summary className="cursor-pointer">أدوات</summary>
          <div className="mt-3 flex flex-col gap-2">
            <p>إضافة أي فيديو موجود في بلاي ليستات القناة ومش موجود في الكتالوج (مبيغيّرش التسجيلات الموجودة).</p>
            <SyncButton label="إضافة الناقص من البلاي ليستات" />
          </div>
        </details>
      )}
    </div>
  );
}

function AllList({
  entries,
  coverOf,
  surahInfo,
  sp,
  cat,
  status,
  surahFilter,
}: {
  entries: [string, CatalogEntry][];
  coverOf: (id: string, e: CatalogEntry) => string | null;
  surahInfo: Map<string, { list: number[]; source: "manual" | "auto" | "none" }>;
  sp: Params;
  cat: string;
  status: string;
  surahFilter: string;
}) {
  const q = normalizeArabic(sp.q ?? "");
  const sort = sp.sort ?? "";
  const page = Math.max(1, Number(sp.page) || 1);

  const rows = entries
    .filter(([id, e]) => {
      const src = surahInfo.get(id)!.source;
      if (surahFilter === "none" && (src !== "none" || !NEEDS_SURAH.has(e.category))) return false;
      if (surahFilter === "linked" && src === "none") return false;
      if ((surahFilter === "manual" || surahFilter === "auto") && src !== surahFilter) return false;
      if (status === "hidden" && !e.hidden) return false;
      if (status === "visible" && e.hidden) return false;
      if (cat === "nocover") {
        if (coverOf(id, e)) return false;
      } else if (cat.includes(":")) {
        if (sectionOf(e) !== cat) return false;
      } else if (cat && e.category !== cat) return false;
      if (!q) return true;
      return normalizeArabic(`${id} ${e.title} ${e.prayerLabel ?? ""} ${e.subtitle ?? ""} ${e.searchText ?? ""}`).includes(q);
    })
    .sort(([, a], [, b]) => {
      const added = (b.addedAt ?? "").localeCompare(a.addedAt ?? "");
      if (sort === "oldest") return -added;
      if (sort === "date") return hijriKey(b) - hijriKey(a) || added;
      if (sort === "title") return (a.title || a.prayerLabel || "").localeCompare(b.title || b.prayerLabel || "", "ar");
      return added;
    });
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const qs = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: sp.q, cat, status, surah: surahFilter, sort })) if (v) u.set(k, v);
    if (p > 1) u.set("page", String(p));
    return `/admin/recordings?${u}`;
  };

  return (
    <section className="flex flex-col gap-3">
      <form action="/admin/recordings" className="flex flex-wrap gap-2">
        {cat && <input type="hidden" name="cat" value={cat} />}
        {status && <input type="hidden" name="status" value={status} />}
        {surahFilter && <input type="hidden" name="surah" value={surahFilter} />}
        <input name="q" defaultValue={sp.q} placeholder="⌕  ابحث بالعنوان أو السورة أو الـ ID…" className={`${input.replace("w-full", "")} min-w-[220px] flex-1 rounded-full`} />
        <select name="sort" defaultValue={sort} aria-label="الترتيب" className={`${input.replace("w-full", "")} rounded-full`}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <button type="submit" className="min-h-11 rounded-full border border-line-strong px-5 text-sm font-semibold hover:border-gold/60">
          بحث
        </button>
      </form>
      <p className="text-[13px] text-muted">{n(rows.length)} تسجيل</p>
      {shown.length === 0 ? (
        <Empty>مفيش تسجيلات بالفلتر ده.</Empty>
      ) : (
        <EntryTable
          rows={shown.map(([id, e]) => {
            const rec = normalizeRecording(fromEntry(id, e));
            return {
              id,
              entry: e,
              label: rec.title || e.prayerLabel || id,
              cover: coverOf(id, e),
              surahs: surahInfo.get(id)!,
              date: e.category === "taraweeh" ? (e.hijriYear ? `${n(e.hijriYear)} هـ` : "") : hijriDateLabel(e.hijriDay, e.hijriMonth, e.hijriYear),
            };
          })}
        />
      )}
      {pages > 1 && (
        <nav className="flex items-center gap-3 text-sm" aria-label="الصفحات">
          {page > 1 && (
            <Link href={qs(page - 1)} className="min-h-11 px-3 py-2.5 text-gold-soft">
              السابق
            </Link>
          )}
          <span className="text-muted">
            صفحة {n(page)} من {n(pages)}
          </span>
          {page < pages && (
            <Link href={qs(page + 1)} className="min-h-11 px-3 py-2.5 text-gold-soft">
              التالي
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
