import { fromEntry, loadCatalog } from "@/lib/admin/catalog";
import { adminManifest } from "@/lib/admin/manifest";
import { DUA_TITLE, surahsMentioned } from "@/lib/surahIndex";
import { toArabicDigits } from "@/lib/format";
import { PageHeader, Stat } from "../../ui";
import { SurahDetect, type TodoItem } from "./client";

export const maxDuration = 60;

/** الخطب والدروس مش متوقع إنها تبقى مربوطة بسورة */
const NEEDS_SURAH = new Set(["fard", "taraweeh", "rare"]);
const AUDIO_BASE = (process.env.AUDIO_BASE_URL ?? "").replace(/\/$/, "");

/**
 * ربط السور أوتوماتيك: بتنزّل قايمة التلاوات الظاهرة اللي مش مربوطة بسورة، وسكريبت على جهازك
 * بيسمعها ويطابقها مع المصحف، وبعدين ترفع النتايج هنا وتراجعها قبل ما تتحفظ.
 */
export default async function SurahDetectPage() {
  const [catalog, manifest] = await Promise.all([loadCatalog(), adminManifest()]);
  const items = catalog?.items ?? {};
  const todo: TodoItem[] = [];
  let noAudio = 0;
  let duas = 0;
  for (const [id, e] of Object.entries(items)) {
    if (e.hidden || !NEEDS_SURAH.has(e.category)) continue;
    // الأدعية مش تلاوة سورة: السكريبت كان بيلاقي فيها آيات الدعاء ويفتكرها سور
    if (DUA_TITLE.test(e.title ?? "") && !/سورة|سوره/.test(e.title ?? "")) {
      if (!e.surahs?.length) duas++;
      continue;
    }
    if (e.surahs?.length || surahsMentioned(fromEntry(id, e)).length) continue;
    const file = manifest[id]?.file;
    if (!file || !AUDIO_BASE) {
      noAudio++;
      continue;
    }
    todo.push({
      id,
      title: e.title || id,
      href: `/${e.category}/${id.startsWith("custom-") ? id : `yt-${id}`}`,
      url: `${AUDIO_BASE}/${file}`,
      duration: manifest[id]?.duration ?? e.durationSec ?? 0,
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="ربط السور"
        sub="سكريبت على جهازك بيسمع التلاوات اللي مش مربوطة بسورة ويطلّع السور. مفيش حاجة بتتحفظ غير لما تعتمدها هنا. والتلاوة المربوطة بتظهر في صفحة السورة والبحث."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat value={toArabicDigits(todo.length)} label="مش مربوطة وليها صوت" hint="دي اللي السكريبت يقدر يسمعها" tone="gold" />
        <Stat value={toArabicDigits(noAudio)} label="لسه فيديو بس" hint="السكريبت مش بيقدر يسمعها" />
        <Stat value={toArabicDigits(duas)} label="دعاء" hint="مش محتاجة سورة" />
      </div>
      <SurahDetect todo={todo} />
    </div>
  );
}
