import { FridayCard } from "@/components/FridayCard";
import { loadDaily } from "@/lib/admin/daily";
import { WirdCard } from "@/components/WirdCard";
import { FridayKahf } from "@/components/FridayKahf";
import { WeeklyTop } from "@/components/WeeklyTop";
import { Hero } from "@/components/Hero";
import { ClipOfDay } from "@/components/ClipOfDay";
import { HomePromo } from "@/components/HomePromo";
import { HomeCollections } from "@/components/HomeCollections";
import { clipFileUrl, loadClips } from "@/lib/clips";
import { HomePlaylists } from "@/components/HomePlaylists";
import { ImamateLog } from "@/components/ImamateLog";
import { SurahMap } from "@/components/SurahMap";
import { homeCollections, surahStats } from "@/lib/homeCollections";
import { buildSurahIndex } from "@/lib/surahIndex";
import { InstallCard } from "@/components/InstallCard";
import { HomeMobile } from "@/components/HomeMobile";
import { DailyMini } from "@/components/DailyMini";
import { NowCard } from "@/components/NowCard";
import { makkahPrayerTimes } from "@/lib/api/prayerTimes";
import { addDays, makkahToday } from "@/lib/imamate";
import { newestAdded } from "@/lib/sort";
import { RamadanCard } from "@/components/RamadanCard";
import { RamadanHome } from "@/components/RamadanHome";
import { EidHome } from "@/components/EidHome";
import { HomeBrowser, type HomeSection } from "@/components/HomeBrowser";
import { recordings } from "@/lib/api";
import { CATEGORIES } from "@/lib/categories";
import type { Recording } from "@/types";
import type { Metadata } from "next";
import { langOf, pageMeta, type LangParams } from "@/lib/i18n/server";
import { makeL } from "@/lib/i18n";

export async function generateMetadata(props: { params: Promise<LangParams> }): Promise<Metadata> {
  const params = await props.params;
  const { t } = makeL(langOf(params));
  // عنوان الرئيسية كامل (من غير «| الشيخ ياسر الدوسري» اللي بيتضاف لباقي الصفحات): ده اللي بيظهر في نتايج جوجل
  // «موقع» في العنوان: الناس بتدوّر «موقع ياسر الدوسري»، و«بدون إعلانات» بيفرّقه عن يوتيوب في النتايج
  return {
    ...pageMeta(params, "/", {
      description: "كل تلاوات الشيخ ياسر الدوسري في مكان واحد: الفروض والتراويح من المسجد الحرام أولًا بأول، والمصحف كاملًا بصوته مع النص مكتوبًا، بدون إعلانات.",
    }),
    title: { absolute: t("موقع الشيخ ياسر الدوسري | تلاوات المسجد الحرام بدون إعلانات") },
  };
}

/** رقم واحد من التاريخ الهجري عشان المقارنة: ١٤٤٨/٠٤/٠٨ ← 14480408 */
const hijriKey = (r: Recording) =>
  r.hijriYear && r.hijriMonth && r.hijriDay ? r.hijriYear * 10000 + r.hijriMonth * 100 + r.hijriDay : null;

/**
 * الأحدث الأول: بتاريخ الصلاة الهجري، ولو متساوي أو مش موجود بتاريخ الرفع.
 * يوتيوب بيرجّع الفيديوهات بترتيب القوايم مش بالتاريخ، فمن غير ده "الأحدث" بيطلع أي حاجة.
 */
function newestFirst(list: Recording[]): Recording[] {
  return [...list].sort((a, b) => {
    const ha = hijriKey(a);
    const hb = hijriKey(b);
    if (ha != null && hb != null && ha !== hb) return hb - ha;
    return (b.addedAt ?? "").localeCompare(a.addedAt ?? "");
  });
}

export default async function HomePage() {
  const [sections, recent, imamate, mushaf, taraweeh, daily, allLists] = await Promise.all([
    Promise.all(
      CATEGORIES.map(async (c): Promise<HomeSection> => {
        const all = await recordings.list({ category: c.slug });
        // المصحف بيفضل بترتيب السور، والباقي الأحدث الأول
        const ordered = c.slug === "mushaf" ? all : newestFirst(all);
        // تواريخ آخر ٥٠ تسجيل، عشان التابات تعرف فيه جديد من آخر زيارة ولا لأ
        const recentAdded = all.flatMap((r) => (r.addedAt ? [r.addedAt] : [])).sort().slice(-50);
        return { slug: c.slug, title: c.title, description: c.description, total: all.length, latest: ordered.slice(0, 5), recentAdded };
      }),
    ),
    recordings.recent(4),
    recordings.imamate(),
    recordings.list({ category: "mushaf" }),
    recordings.list({ category: "taraweeh" }),
    loadDaily(),
    // كل التسجيلات، عشان نلاقي تلاوات اليوم بالـ ID بتاعها
    Promise.all(CATEGORIES.map((c) => recordings.list({ category: c.slug }))),
  ]);

  // تلاوة اليوم: بنبعت للمتصفح التلاوات المختارة بس، وهو بيختار حسب تاريخ النهارده
  const byId = new Map(allLists.flat().map((r) => [r.id, r]));
  const dailyPool = (daily?.pool ?? []).flatMap((id) => byId.get(id) ?? []);
  const dailyPinned = Object.fromEntries(
    Object.entries(daily?.pinned ?? {}).flatMap(([date, id]) => (byId.has(id) ? [[date, byId.get(id)!]] : [])),
  );
  // الفترات اللي لسه مخلصتش بس
  const dailyPeriods = (daily?.periods ?? [])
    .filter((p) => p.to >= new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10))
    .map((p) => ({ from: p.from, to: p.to, items: p.ids.flatMap((id) => byId.get(id) ?? []) }));

  // سورة الكهف: الصوت أولًا، ولو مش موجود نسخة الفيديو
  // الورد: كل نسخ المصحف (المرتل من mp3quran، والمركز السعودي)، والزائر بيختار يسمع من أنهي واحدة
  const wirdItems = mushaf;
  const kahf = mushaf.find((r) => r.surah === 18 && !r.youtubeId) ?? mushaf.find((r) => r.surah === 18) ?? null;

  // سجلّ الإمامة: الفروض في آخر ٣ شهور هجرية فيها تسجيلات بس، عشان منبعتش الأرشيف كله للمتصفح
  const fardAll = allLists.flat().filter((r) => r.category === "fard" && r.hijriYear && r.hijriMonth && r.hijriDay);
  const logMonths = [...new Set(fardAll.map((r) => r.hijriYear! * 100 + r.hijriMonth!))].sort((a, b) => b - a).slice(0, 3);
  const logRecordings = fardAll.filter((r) => logMonths.includes(r.hijriYear! * 100 + r.hijriMonth!));

  // خريطة السور والمجموعات: من نفس الفهرس اللي بيبني صفحة /surah (من وصف يوتيوب)
  const surahIndex = buildSurahIndex(allLists.flat());
  const stats = surahStats(surahIndex);
  const collections = homeCollections(allLists.flat(), surahIndex);

  // مقتطف اليوم: من آخر ٣٠ مقطع، والاختيار بيحصل في المتصفح بتاريخ مكة
  const allClips = await loadClips();
  const clipCards = allClips.slice(0, 30).map((c) => ({ id: c.id, title: c.title, poster: clipFileUrl(c.posterKey) }));
  // رئيسية رمضان: مقاطع ليالي رمضان (المربوطة بتسجيل تراويح فيه السنة والليلة)، الأحدث الأول. ولو مفيش: كل المقاطع
  const nightOf = new Map(taraweeh.filter((r) => r.hijriYear && r.night).map((r) => [r.id, r]));
  const ramadanClipCards = allClips
    .flatMap((c) => {
      const r = c.recordingId ? nightOf.get(c.recordingId) : undefined;
      return r ? [{ id: c.id, title: c.title, poster: clipFileUrl(c.posterKey), year: r.hijriYear!, night: r.night!, at: c.createdAt }] : [];
    })
    .sort((a, b) => b.year - a.year || b.night - a.night || b.at.localeCompare(a.at))
    .slice(0, 30)
    .map(({ at: _at, night: _night, ...c }) => c);

  // العيد: ملخص آخر رمضان عندنا تسجيلاته
  const eidYear = Math.max(0, ...taraweeh.map((r) => r.hijriYear ?? 0));
  const eidRecs = taraweeh.filter((r) => r.hijriYear === eidYear && r.night);
  const eidIds = new Set(eidRecs.map((r) => r.id));
  const eid = {
    year: eidYear,
    nights: new Set(eidRecs.map((r) => r.night)).size,
    lastNight: eidRecs.length ? Math.max(...eidRecs.map((r) => r.night!)) : null,
    hours: Math.round(eidRecs.reduce((s, r) => s + (r.durationSec ?? 0), 0) / 3600),
    clips: allClips.filter((c) => c.recordingId && eidIds.has(c.recordingId)).map((c) => ({ id: c.id, title: c.title, poster: clipFileUrl(c.posterKey) })),
  };

  const restStats = sections.filter((s) => s.total > 0 && s.slug !== "rare").map((s) => ({ slug: s.slug, title: s.title, total: s.total }));
  // رئيسية رمضان: «تلاوات الشيخ طول السنة» فيها كمان المقتطفات كلها (مش مقاطع رمضان بس)
  const ramadanRest = allClips.length ? [...restStats, { slug: "clips", title: "مقتطفات", total: allClips.length }] : restStats;

  const newest = newestAdded(allLists.flat()).slice(0, 5);

  // «مسار اليوم» على الموبايل: مواقيت مكة حوالين النهارده (لو Aladhan وقع، الكارت بيستخدم مواقيت تقريبية)،
  // وآخر فرض أمّ بيه الشيخ للأسابيع اللي مش في الجدول
  const today = makkahToday(new Date());
  const times = await makkahPrayerTimes([addDays(today, -1), today, addDays(today, 1)]).catch(() => ({}));
  const lastFard = newestFirst(fardAll)[0] ?? null;

  return (
    <>
    {/*
      رئيسيتين في نفس الصفحة، وواحدة بس بتظهر حسب data-season (globals.css):
      رمضان الأول عشان رابط «ختمتي» (/#khatma) يلاقي بانر الختمة اللي في رمضان.
    */}
    <div className="season-ramadan">
      <div className="season-eid">
        <EidHome {...eid} />
      </div>
      <div className="season-no-eid">
        <RamadanHome
          taraweeh={taraweeh}
          imamate={imamate}
          clips={ramadanClipCards.length ? ramadanClipCards : clipCards}
          stats={ramadanRest}
          wirdItems={wirdItems}
        />
      </div>
    </div>
    {/* الوضع العادي: على الموبايل الرئيسية الجديدة (زي التطبيق)، ومن md وفوق زي البرودكشن */}
    <div className="season-regular">
    <div className="md:hidden">
      <HomeMobile newest={newest} collections={collections} clips={clipCards} wirdItems={wirdItems} now={<NowCard slots={imamate} times={times} last={lastFard} />} daily={<DailyMini pool={dailyPool} pinned={dailyPinned} periods={dailyPeriods} />} />
    </div>
    <div className="hidden flex-col gap-12 md:flex">
      {/* إعلان واحد فوق الهيرو على الديسكتوب، وعلى الموبايل بعد «أحدث صلوات الحرم»: ربط الأجهزة أو الإذاعة (HomePromo) */}
      <Hero recent={recent} imamate={imamate} dailyPool={dailyPool} dailyPinned={dailyPinned} dailyPeriods={dailyPeriods} top={<HomePromo />} />
      <div className="empty:hidden lg:hidden">
        <HomePromo />
      </div>
      {/* يوم الجمعة بس (من مغرب الخميس): أول حاجة بعد الهيرو */}
      <FridayKahf kahf={kahf} />
      <FridayCard slots={imamate} />
      {/* يوم الخميس بس: الأكثر استماعًا في آخر أسبوع */}
      <WeeklyTop />
      <HomePlaylists />
      <ClipOfDay clips={clipCards} />
      <WirdCard items={wirdItems} dismissible />
      <SurahMap stats={stats} />
      <ImamateLog recordings={logRecordings} />
      <RamadanCard slots={imamate} recordings={taraweeh} />
      <HomeCollections collections={collections} />
      {/* القسم اللي لسه مفيهوش تسجيلات (زي التلاوات النادرة في الأول) مبيظهرش كتاب */}
      <HomeBrowser sections={sections.filter((s) => s.total > 0)} />
      <InstallCard />
    </div>
    </div>
    </>
  );
}