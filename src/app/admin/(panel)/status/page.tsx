import { loadCatalog } from "@/lib/admin/catalog";
import { loadDaily } from "@/lib/admin/daily";
import { loadImamateDoc } from "@/lib/admin/imamateStore";
import { adminManifest } from "@/lib/admin/manifest";
import { listKeys, r2Enabled } from "@/lib/admin/r2";
import { recordings } from "@/lib/api";
import { fetchMushaf } from "@/lib/api/mp3quran";
import { makkahPrayerTimes } from "@/lib/api/prayerTimes";
import { fetchYoutubeMushaf } from "@/lib/api/youtube";
import { makkahToday } from "@/lib/imamate";
import { countSubscriptions, countWirdReminders } from "@/lib/push/server";
import { getCategory } from "@/lib/categories";
import Link from "next/link";
import { btnSec, card, PageHeader } from "../../ui";
import { VideoOnlyList, type VideoOnlyItem } from "./VideoOnlyList";
import { RefreshAllButton } from "./RefreshAllButton";

// الفحوصات بتكلّم يوتيوب و R2 وغيرهم، فممكن تاخد ثواني
export const maxDuration = 60;

type Level = "ok" | "warn" | "error";
interface Check {
  title: string;
  level: Level;
  message: string;
  details?: string[];
}

/** بيشغّل الفحص، ولو رمى خطأ بيبقى "error" برسالة الخطأ */
async function run(title: string, fn: () => Promise<Omit<Check, "title">>): Promise<Check> {
  try {
    return { title, ...(await fn()) };
  } catch (err) {
    return { title, level: "error", message: err instanceof Error ? err.message : String(err) };
  }
}

const n = (x: number) => x.toLocaleString("ar-EG");

export default async function AdminStatusPage() {
  const startedAt = Date.now();
  const audioBase = process.env.AUDIO_BASE_URL ?? "";

  const checks = await Promise.all([
    run("التخزين (R2)", async () => {
      if (!r2Enabled()) return { level: "error", message: "متغيرات R2_* ناقصة على Vercel، فاللوحة مش هتقدر تحفظ أي حاجة." };
      // البلاغات ليها صفحتها، فمش بتتحسب هنا مع ملفات الإعدادات
      const keys = (await listKeys("admin/")).filter((k) => !k.startsWith("admin/reports/"));
      return { level: "ok", message: `متصل، وفيه ${n(keys.length)} ملف إعدادات.` };
    }),

    run("الكتالوج والتسجيلات", async () => {
      const [catalog, manifest] = await Promise.all([loadCatalog(), adminManifest()]);
      if (!catalog) return { level: "warn", message: "الكتالوج لسه متعملش، والموقع بيعرض من بلاي ليستات يوتيوب." };
      const entries = Object.entries(catalog.items);
      const visible = entries.filter(([, e]) => !e.hidden);
      const byCat: Record<string, number> = {};
      for (const [, e] of visible) byCat[e.category] = (byCat[e.category] ?? 0) + 1;
      const noAudio = visible.filter(([id]) => !manifest[id]).length;
      const pending = Object.keys(manifest).filter((id) => !catalog.items[id]).length;
      return {
        level: pending > 0 ? "warn" : "ok",
        message: `${n(visible.length)} تسجيل ظاهر، و${n(entries.length - visible.length)} مخفي.${pending ? ` فيه ${n(pending)} بانتظار التصنيف.` : ""}`,
        details: [
          `الفروض: ${n(byCat.fard ?? 0)} · التراويح: ${n(byCat.taraweeh ?? 0)} · الخطب: ${n(byCat.lectures ?? 0)} · النادرة: ${n(byCat.rare ?? 0)}`,
          `ملفات الصوت في الفهرس: ${n(Object.keys(manifest).length)}`,
          `تسجيلات لسه فيديو (ملهاش ملف صوت): ${n(noAudio)}`,
          `آخر تعديل للكتالوج: ${new Date(catalog.updatedAt).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })}`,
        ],
      };
    }),

    run("ملفات الصوت للزوار", async () => {
      if (!audioBase) return { level: "warn", message: "AUDIO_BASE_URL فاضي، فكل التسجيلات بتتشغّل من يوتيوب." };
      const res = await fetch(`${audioBase.replace(/\/$/, "")}/manifest.json`, { cache: "no-store" });
      if (!res.ok) return { level: "error", message: `الفهرس العام مش بيفتح (${res.status}). الزوار هيشوفوا فيديو بدل الصوت.` };
      const devUrl = audioBase.includes(".r2.dev");
      return {
        level: devUrl ? "warn" : "ok",
        message: devUrl ? "شغال، بس من رابط r2.dev التجريبي، وده عليه حد للسرعة. اربطه بدومين قبل ما الزيارات تزيد." : "شغال من الدومين الخاص.",
        details: [audioBase],
      };
    }),

    run("يوتيوب", async () => {
      const key = process.env.YOUTUBE_API_KEY;
      if (!key) return { level: "error", message: "YOUTUBE_API_KEY مش موجود." };
      const channel = process.env.YOUTUBE_CHANNEL_ID ?? "UClncV9OLPto_MinRzGfjr2g";
      const res = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=id&id=${channel}&key=${key}`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.message ?? res.status;
        return {
          level: "error",
          message: reason === "quotaExceeded" ? "حصة يوتيوب اليومية خلصت. بترجع بعد منتصف الليل بتوقيت المحيط الهادي." : `المفتاح مش شغال: ${reason}`,
        };
      }
      const mushaf = await fetchYoutubeMushaf();
      const asAudio = mushaf.filter((r) => !r.youtubeId).length;
      return { level: "ok", message: "المفتاح شغال.", details: [`المصحف (المركز السعودي): ${n(mushaf.length)} سورة، منها ${n(asAudio)} صوت`] };
    }),

    run("المصحف (mp3quran)", async () => {
      const list = await fetchMushaf();
      return list.length >= 114
        ? { level: "ok", message: `${n(list.length)} سورة متاحة.` }
        : { level: "warn", message: `متاح ${n(list.length)} سورة بس من ١١٤.` };
    }),

    run("جدول الإمامة", async () => {
      const [doc, slots] = await Promise.all([loadImamateDoc(), recordings.imamate()]);
      const today = makkahToday(new Date());
      const upcoming = slots.filter((s) => s.date >= today);
      const source = doc ? "من لوحة التحكم" : "من Google Sheet (لسه ما اتنقلش للوحة)";
      if (!upcoming.length)
        return { level: "warn", message: "مفيش مواعيد إمامة جاية في الجدول. لو الجدول الجديد اتعلن، ضيفه من «جدول الإمامة».", details: [source] };
      const last = upcoming[upcoming.length - 1].date;
      return { level: doc ? "ok" : "warn", message: `${n(upcoming.length)} موعد جاي، لحد ${last}.`, details: [source] };
    }),

    run("مواقيت الصلاة (Aladhan)", async () => {
      const times = await makkahPrayerTimes([makkahToday(new Date())]);
      return Object.keys(times).length ? { level: "ok", message: "شغالة." } : { level: "warn", message: "ما رجعتش مواقيت، فالمواعيد هتظهر من غير ساعة." };
    }),

    run("تلاوة اليوم", async () => {
      const daily = await loadDaily();
      const size = daily?.pool.length ?? 0;
      return size
        ? { level: size < 7 ? "warn" : "ok", message: `في القايمة ${n(size)} تلاوة.${size < 7 ? " ضيف أكتر علشان التلاوة ما تتكررش كتير." : ""}` }
        : { level: "warn", message: "القايمة فاضية، فكارت «تلاوة اليوم» مش ظاهر في الرئيسية." };
    }),

    run("الإشعارات", async () => {
      if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY)
        return { level: "error", message: "مفاتيح VAPID ناقصة على Vercel، فالإشعارات مش هتشتغل." };
      const [subs, wird] = await Promise.all([countSubscriptions(), countWirdReminders()]);
      if (!process.env.CRON_SECRET)
        return { level: "warn", message: `مفعّلة (${n(subs)} مشترك)، بس CRON_SECRET مش متظبط، فتذكير الورد اليومي مش هيتبعت.` };
      return { level: "ok", message: `مفعّلة، وعدد المشتركين ${n(subs)}، ومنهم ${n(wird)} مفعّل تذكير الورد.` };
    }),

    run("إعدادات عامة", async () => {
      const problems: string[] = [];
      if ((process.env.ADMIN_PASSWORD ?? "").length < 16) problems.push("باسورد اللوحة أقصر من ١٦ حرف.");
      if (!process.env.NEXT_PUBLIC_SITE_URL && !process.env.VERCEL_PROJECT_PRODUCTION_URL)
        problems.push("رابط الموقع مش معروف، فروابط المشاركة وخريطة الموقع ممكن تبقى غلط.");
      return problems.length ? { level: "warn", message: "فيه حاجات تستاهل تتظبط.", details: problems } : { level: "ok", message: "تمام." };
    }),
  ]);

  // التسجيلات اللي لسه فيديو بالتحديد: من الكتالوج (ظاهرة ومش متحوّلة لصوت) + سور المركز السعودي اللي لسه فيديو
  const videoOnly: VideoOnlyItem[] = await (async () => {
    try {
      const [catalog, manifest, ytMushaf] = await Promise.all([loadCatalog(), adminManifest(), fetchYoutubeMushaf().catch(() => [])]);
      const out: VideoOnlyItem[] = [];
      for (const [id, e] of Object.entries(catalog?.items ?? {})) {
        if (e.hidden || id.startsWith("custom-") || manifest[id]) continue;
        out.push({ id, title: e.title || e.prayerLabel || id, group: getCategory(e.category)?.title ?? e.category });
      }
      for (const r of ytMushaf) if (r.youtubeId && !manifest[r.youtubeId]) out.push({ id: r.youtubeId, title: r.title, group: "المصحف (المركز السعودي)" });
      return out;
    } catch {
      return [];
    }
  })();

  const counts = { ok: 0, warn: 0, error: 0 };
  for (const c of checks) counts[c.level]++;
  // مشاكل الأول، وبعدين الملاحظات
  const order = { error: 0, warn: 1, ok: 2 };
  const bad = checks.filter((c) => c.level !== "ok").sort((a, b) => order[a.level] - order[b.level]);
  const good = checks.filter((c) => c.level === "ok");
  const took = ((Date.now() - startedAt) / 1000).toLocaleString("ar-EG", { maximumFractionDigits: 1 });
  const head = counts.error ? "#E5636B" : counts.warn ? "#E6B98C" : "#6FCF97";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="حالة الموقع" sub="فحص سريع لكل حاجة الموقع معتمد عليها. لو فيه حاجة حمرا، ابدأ بيها.">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- تحميل كامل للصفحة مقصود */}
        <a href="/admin/status" className={btnSec}>
          افحص تاني
        </a>
        <RefreshAllButton className={btnSec} />
      </PageHeader>

      <div className={`${card} flex items-center gap-4 p-5`} style={{ background: `linear-gradient(135deg, ${head}1f, rgb(var(--c-surface)) 60%)` }}>
        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-[#0D1512]" style={{ background: head }}>
          {counts.error ? "!" : counts.warn ? "!" : "✓"}
        </span>
        <div className="flex flex-col">
          <b className="text-lg sm:text-xl">
            {n(counts.ok)} من {n(checks.length)} شغالين
            {counts.error ? `، ${n(counts.error)} فيهم مشكلة` : ""}
            {counts.warn ? `، ${n(counts.warn)} محتاجين نظرة` : ""}
          </b>
          <span className="text-[13px] text-muted">الفحص خد {took} ثانية</span>
        </div>
      </div>

      {bad.length > 0 && (
        <ul className={`${card} overflow-hidden`}>
          {bad.map((c) => (
            <CheckRow key={c.title} c={c} />
          ))}
        </ul>
      )}
      {good.length > 0 && (
        <>
          <h2 className="mt-1 text-base font-bold">شغالين تمام</h2>
          <ul className={`${card} overflow-hidden`}>
            {good.map((c) => (
              <CheckRow key={c.title} c={c} />
            ))}
          </ul>
        </>
      )}

      <section id="video-only" aria-labelledby="video-only-title" className="flex scroll-mt-20 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="video-only-title" className="text-xl font-bold">
            لسه فيديو {videoOnly.length > 0 && <span className="text-base font-normal text-muted">({n(videoOnly.length)})</span>}
          </h2>
          <p className="text-[13px] leading-6 text-muted">
            التسجيلات دي بتتشغّل من يوتيوب لأن ملهاش ملف صوت. انسخ روابطها أو نزّلها كملف txt، ونزّل الصوت بتاعها هي بس (مثلًا yt-dlp -a video-only.txt)، وبعدين ارفعها بنفس
            الطريقة اللي بتحوّل بيها الفيديوهات لصوت.
          </p>
        </div>
        <VideoOnlyList items={videoOnly} />
      </section>
    </div>
  );
}

const LEVEL = {
  ok: { color: "#6FCF97", label: "شغال" },
  warn: { color: "#E6B98C", label: "محتاج نظرة" },
  error: { color: "#E5636B", label: "مشكلة" },
} as const;

/** الصفحة اللي تصلّح منها كل فحص */
const FIX: Record<string, [string, string]> = {
  "الكتالوج والتسجيلات": ["/admin/recordings?tab=pending", "التسجيلات"],
  "جدول الإمامة": ["/admin/imamate", "جدول الإمامة"],
  "تلاوة اليوم": ["/admin/daily", "تلاوة اليوم"],
  "الإشعارات": ["/admin/notify", "الإشعارات"],
};

function CheckRow({ c }: { c: Check }) {
  const lv = LEVEL[c.level];
  const fix = c.level !== "ok" ? FIX[c.title] : undefined;
  return (
    <li className="grid grid-cols-[14px_minmax(0,1fr)_auto] items-start gap-x-3.5 gap-y-1 border-b border-line/70 px-4 py-3.5 last:border-0 sm:grid-cols-[14px_200px_minmax(0,1fr)_auto] sm:items-center">
      <span aria-hidden className="mt-1.5 h-2.5 w-2.5 rounded-full sm:mt-0" style={{ background: lv.color, boxShadow: `0 0 0 4px ${lv.color}22` }} />
      <b className="text-sm">
        {c.title}
        <span className="sr-only"> ({lv.label})</span>
      </b>
      <div className="col-start-2 flex min-w-0 flex-col gap-0.5 sm:col-start-auto">
        <span className="text-[13px]" style={{ color: c.level === "ok" ? "#C9D2CD" : lv.color }}>
          {c.message}
        </span>
        {c.details?.map((d) => (
          <span key={d} dir="auto" className="break-all text-xs leading-5 text-muted">
            {d}
          </span>
        ))}
      </div>
      <span className="col-start-3 row-start-1 sm:col-start-auto sm:row-start-auto">
        {fix ? (
          <Link href={fix[0]} className="inline-flex min-h-9 items-center whitespace-nowrap rounded-full border border-line-strong px-4 text-[13px] font-semibold hover:border-gold/60">
            {fix[1]} ›
          </Link>
        ) : (
          <span className="text-xs text-muted">{lv.label}</span>
        )}
      </span>
    </li>
  );
}
