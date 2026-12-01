import { fromEntry, loadCatalog } from "@/lib/admin/catalog";
import { adminManifest } from "@/lib/admin/manifest";
import { DUA_TITLE, surahsMentioned } from "@/lib/surahIndex";
import { toArabicDigits } from "@/lib/format";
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-4xl font-bold">ربط السور</h1>
        <p className="leading-7 text-muted">
          سكريبت على جهازك بيسمع التلاوات اللي مش مربوطة بسورة، ويطابق اللي سمعه مع نص المصحف، ويطلّع السور. مفيش حاجة بتتحفظ غير لما تراجعها هنا.
        </p>
      </div>
      <p className="rounded-2xl border border-line bg-raised p-4 text-sm leading-7">
        فيه <strong>{toArabicDigits(todo.length)}</strong> تلاوة ظاهرة مش مربوطة بسورة وليها ملف صوت.
        {noAudio > 0 && ` و${toArabicDigits(noAudio)} تانيين لسه فيديو يوتيوب من غير صوت، ودول السكريبت مش بيقدر يسمعهم.`}
        {duas > 0 && ` و${toArabicDigits(duas)} تسجيل دعاء مش داخلين في القايمة، لأن الدعاء مش تلاوة سورة.`}
      </p>
      <SurahDetect todo={todo} />
    </div>
  );
}
